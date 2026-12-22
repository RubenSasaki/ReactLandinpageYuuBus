// Worker de yuubus.com en Cloudflare.
// Todo el sitio es estático (dist/). Este Worker solo atiende lo que cambia con
// el reloj o con la agenda: /eventos/, /events-preview.json y /sitemap-eventos.xml.
import { normalizeEvents, eventState } from './event-contract.mjs'
import { listing, detail, missing, unavailable } from './event-render.mjs'
import { indexacion } from './event-policy.mjs'
import { eventosCerca } from './event-piloto.mjs'
import { urlset } from '../src/lib/sitemap.mjs'

const FRESH_MS = 60_000
const STALE_MS = 300_000
const MAX_BYTES = 5_000_000

export function cached(loader, { clock = Date.now } = {}) {
  let value, fetchedAt = 0, pending
  return async (...args) => {
    if (value && clock() - fetchedAt < FRESH_MS) return { value, fetchedAt, stale: false }
    pending ??= Promise.resolve().then(() => loader(...args)).then((next) => {
      value = next; fetchedAt = clock(); return { value, fetchedAt, stale: false }
    }).catch((error) => {
      // Nunca se sustituye un fallo por una agenda vacía; solo se sirve la última válida un rato.
      if (value && clock() - fetchedAt < STALE_MS) return { value, fetchedAt, stale: true }
      throw error
    }).finally(() => { pending = undefined })
    return pending
  }
}

async function readJson(url, init, fetcher = fetch) {
  const response = await fetcher(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(12_000) })
  if (!response.ok) throw Error(`Upstream HTTP ${response.status}`)
  const text = await response.text()
  if (text.length > MAX_BYTES) throw Error('Upstream payload too large')
  return JSON.parse(text)
}

// La respuesta de Supabase se comparte entre isolates del mismo centro de datos con la
// Cache API durante 5 min: como máximo ~288 consultas al día por centro de datos, haya
// el tráfico que haya. El estado (próximo, en curso, finalizado) se calcula en cada
// petición con el reloj, así que no depende de esta caché.
export const DATA_TTL_S = 300
const CACHE_KEY = 'https://cache.yuubus.internal/eventos-publicos/v1'

export async function loadEvents(env, fetcher = fetch, cache = globalThis.caches?.default) {
  const url = env.EVENTS_SUPABASE_URL
  const key = env.EVENTS_SUPABASE_PUBLISHABLE_KEY
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url || '') || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || '')) {
    throw Error('Missing public Supabase configuration')
  }
  let raw
  const hit = cache ? await cache.match(CACHE_KEY).catch(() => undefined) : undefined
  if (hit) raw = await hit.json()
  else {
    raw = await readJson(`${url}/rest/v1/rpc/eventos_publicos`, {
      method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}',
    }, fetcher)
  }
  const events = normalizeEvents(raw)
  if (events.some((e) => !e.start || !e.end)) throw Error('Missing event instants')
  // Solo se comparte una respuesta que pasó el contrato.
  if (cache && !hit) await cache.put(CACHE_KEY, new Response(JSON.stringify(raw), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${DATA_TTL_S}` } })).catch(() => {})
  return events
}

export const currentEvents = (events, now = new Date()) => events.filter((e) => eventState(e, now) !== 'Finalizado')

const getEvents = cached(loadEvents)

// Índices estáticos generados en el build (rutas y paradas principales): sin red externa
// ni consultas extra a Supabase.
async function staticIndex(env, request, file, vacio = []) {
  try {
    const response = await env.ASSETS.fetch(new URL(file, request.url))
    return response.ok ? await response.json() : vacio
  } catch {
    return vacio
  }
}

const STOP_RADIUS_M = 500
export function distanceM(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x))
}

// Paradas principales a menos de 500 m del recinto, calculadas con las coordenadas del evento.
export function nearbyStopsBlock(event, stops) {
  if (!event.coordinates || !Array.isArray(stops)) return ''
  const near = stops
    .map((s) => ({ ...s, d: distanceM(event.coordinates, s) }))
    .filter((s) => s.d <= STOP_RADIUS_M)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
  if (!near.length) return ''
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]))
  const items = near.map((s) => `<li><a href="/paradas/${esc(s.slug)}/">${esc(s.title)}</a><span class="derecha">${Math.round(s.d)} m · ${esc(s.codes.join(', '))}</span></li>`).join('')
  return `<section class="bloque" aria-labelledby="paradas-cerca"><h2 id="paradas-cerca">Paradas principales a menos de ${STOP_RADIUS_M} m</h2><ul class="lista-simple">${items}</ul><p class="aviso">Distancia en línea recta desde la ubicación del evento. Confirma horarios y servicio antes de salir.</p></section>`
}

function respond(request, status, body, { type = 'text/html; charset=utf-8', cache = 'no-store', extra = {} } = {}) {
  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extra,
  }
  return new Response(request.method === 'HEAD' ? null : body, { status, headers })
}

export async function handleEvents(request, env, { load = getEvents, clock = () => new Date() } = {}) {
  const url = new URL(request.url)
  const path = url.pathname
  if (!['GET', 'HEAD'].includes(request.method)) {
    return respond(request, 405, 'Method not allowed', { type: 'text/plain; charset=utf-8', extra: { Allow: 'GET, HEAD' } })
  }
  const json = path.endsWith('.json')
  const xml = path.endsWith('.xml')
  // /eventos y /eventos/slug sin barra final redirigen a la forma canónica, aun sin agenda.
  if (!json && !xml && !path.endsWith('/')) return Response.redirect(new URL(path + '/' + url.search, url).href, 301)
  try {
    const snapshot = await load(env)
    const now = clock()
    const events = currentEvents(snapshot.value, now)
    // Ninguna respuesta vive más que el primer cierre de evento ni más de 60 s.
    const seconds = events.length
      ? Math.max(0, Math.min(60, ...events.map((e) => Math.floor((Date.parse(e.end) - now.getTime()) / 1000))))
      : 60
    const cache = snapshot.stale ? 'no-store' : `public, max-age=0, s-maxage=${seconds}, must-revalidate`
    const extra = { 'X-Catalog-State': snapshot.stale ? 'stale' : 'fresh' }

    if (path === '/events-preview.json') {
      const preview = events.slice(0, 3).map(({ id, slug, title, venue, image, imageAlt, startDate }) => ({ id, slug, title, venue, image, imageAlt, startDate }))
      return respond(request, 200, JSON.stringify({ fetchedAt: new Date(snapshot.fetchedAt).toISOString(), events: preview }), { type: 'application/json; charset=utf-8', cache, extra })
    }
    // Guía para fichas piloto: lugares, rutas y paradas registradas, textos de búsqueda.
    const guia = await staticIndex(env, request, '/eventos-guia.json', null)
    if (path === '/eventos-cerca.json') {
      return respond(request, 200, JSON.stringify({ eventos: eventosCerca(events, guia, now) }), { type: 'application/json; charset=utf-8', cache, extra })
    }
    // Vigentes y finalizados con valor histórico (ver event-policy.mjs).
    const indexables = snapshot.value.filter((e) => indexacion(e, now).indexar)
    const historicos = indexables.filter((e) => indexacion(e, now).motivo === 'historico').reverse().slice(0, 6)
    if (path === '/sitemap-eventos.xml') {
      const lastmod = (e) => (e.updatedAt ?? '').slice(0, 10) || undefined
      const body = urlset([...(events.length ? [{ path: '/eventos/' }] : []), ...indexables.map((e) => ({ path: `/eventos/${e.slug}/`, lastmod: lastmod(e) }))])
      return respond(request, 200, body, { type: 'application/xml; charset=utf-8', cache, extra })
    }
    const slug = path.replace(/^\/eventos\/?/, '').replace(/\/$/, '')
    if (!slug) return respond(request, 200, listing(events, historicos, guia, now), { cache, extra })
    // Un evento terminado que la agenda todavía publica se muestra como «Finalizado»;
    // se indexa o no según event-policy.mjs. Uno que ya no está en la agenda: 404.
    const event = snapshot.value.find((e) => e.slug === slug)
    if (!event) return respond(request, 404, missing(), { cache, extra })
    const [routes, stops] = await Promise.all([staticIndex(env, request, '/routes-index.json'), staticIndex(env, request, '/paradas-index.json')])
    const html = detail(event, routes, now, nearbyStopsBlock(event, stops), guia)
    return respond(request, 200, html, { cache, extra })
  } catch {
    if (json) return respond(request, 503, JSON.stringify({ error: 'Agenda temporalmente no disponible' }), { type: 'application/json; charset=utf-8', extra: { 'Retry-After': '60' } })
    if (xml) return respond(request, 503, '', { type: 'application/xml; charset=utf-8', extra: { 'Retry-After': '60' } })
    return respond(request, 503, unavailable(), { extra: { 'Retry-After': '60' } })
  }
}

export function isEventPath(pathname) {
  return /^\/eventos(?:\/|$)/.test(pathname) || ['/events-preview.json', '/eventos-cerca.json', '/sitemap-eventos.xml'].includes(pathname)
}

// Preview privado (wrangler.preview.jsonc): contraseña y noindex en todo. Si falta la
// contraseña, no se sirve nada (falla cerrado).
const encoder = new TextEncoder()
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest('SHA-256', encoder.encode(v))))
  const u = new Uint8Array(x), w = new Uint8Array(y)
  let diff = 0
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ w[i]
  return diff === 0
}
export async function previewGate(request, env) {
  if (env.PREVIEW !== '1') return null
  const token = env.PREVIEW_TOKEN
  if (!token || token.length < 12) return new Response('Preview sin contraseña configurada.', { status: 503, headers: { 'X-Robots-Tag': 'noindex, nofollow' } })
  const header = request.headers.get('Authorization') ?? ''
  let pass = ''
  try { pass = header.startsWith('Basic ') ? atob(header.slice(6)).split(':').slice(1).join(':') : '' } catch { pass = '' }
  if (pass && await sameSecret(pass, token)) return null
  return new Response('Acceso restringido a revisión.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="YuuBus preview", charset="UTF-8"', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' },
  })
}

async function route(request, env) {
  const { pathname } = new URL(request.url)
  if (isEventPath(pathname)) return handleEvents(request, env)
  return env.ASSETS.fetch(request)
}

export default {
  async fetch(request, env) {
    const blocked = await previewGate(request, env)
    if (blocked) return blocked
    const response = await route(request, env)
    if (env.PREVIEW !== '1') return response
    const copy = new Response(response.body, response)
    copy.headers.set('X-Robots-Tag', 'noindex, nofollow')
    copy.headers.set('Cache-Control', 'private, no-store')
    return copy
  },
}
