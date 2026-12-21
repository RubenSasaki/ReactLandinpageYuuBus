// Worker de yuubus.com en Cloudflare.
// Todo el sitio es estático (dist/). Este Worker solo atiende lo que cambia con
// el reloj o con la agenda: /eventos/, /events-preview.json y /sitemap-eventos.xml.
import { normalizeEvents, eventState } from './event-contract.mjs'
import { listing, detail, missing, shell } from './event-render.mjs'
import { urlset } from '../src/lib/sitemap.mjs'

const FRESH_MS = 60_000
const STALE_MS = 300_000
const MAX_BYTES = 5_000_000

// Mismos recursos que usa hoy la portada, para que compartir, el estado del
// evento y el consentimiento de cookies sigan funcionando igual.
export const ASSETS = {
  styles: '<link rel="stylesheet" href="/assets/main-lCZxVQGV.css">',
  scripts: '<script type="module" src="/assets/main-CVQEASE8.js"></script>',
}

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

export async function loadEvents(env, fetcher = fetch) {
  const url = env.EVENTS_SUPABASE_URL
  const key = env.EVENTS_SUPABASE_PUBLISHABLE_KEY
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url || '') || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || '')) {
    throw Error('Missing public Supabase configuration')
  }
  const raw = await readJson(`${url}/rest/v1/rpc/eventos_publicos`, {
    method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}',
  }, fetcher)
  const events = normalizeEvents(raw)
  if (events.some((e) => !e.start || !e.end)) throw Error('Missing event instants')
  return events
}

export const currentEvents = (events, now = new Date()) => events.filter((e) => eventState(e, now) !== 'Finalizado')

const getEvents = cached(loadEvents)

// Índices estáticos generados en el build (rutas y paradas principales): sin red externa
// ni consultas extra a Supabase.
async function staticIndex(env, request, file) {
  try {
    const response = await env.ASSETS.fetch(new URL(file, request.url))
    return response.ok ? await response.json() : []
  } catch {
    return []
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
  const items = near.map((s) => `<li><a href="/paradas/${esc(s.slug)}/">${esc(s.title)}</a> · a ${Math.round(s.d)} m · ${esc(s.codes.join(', '))}</li>`).join('')
  return `<section class="event-mobility" aria-labelledby="paradas-cerca"><div><p class="section-tag">PARADAS CERCA</p><h2 id="paradas-cerca">Paradas registradas a menos de ${STOP_RADIUS_M} m</h2><ul>${items}</ul><p><small>Distancia en línea recta desde la ubicación del evento. Confirma horarios y servicio antes de salir.</small></p></div></section>`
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
    if (path === '/sitemap-eventos.xml') {
      const body = urlset([{ path: '/eventos/' }, ...events.map((e) => ({ path: `/eventos/${e.slug}/` }))])
      return respond(request, 200, body, { type: 'application/xml; charset=utf-8', cache, extra })
    }
    const slug = path.replace(/^\/eventos\/?/, '').replace(/\/$/, '')
    if (!slug) return respond(request, 200, listing(events, ASSETS), { cache, extra })
    // Un evento terminado que la agenda todavía publica se muestra como «Finalizado»
    // (noindex). Uno que ya no está en la agenda no existe: 404.
    const event = snapshot.value.find((e) => e.slug === slug)
    if (!event) return respond(request, 404, missing(ASSETS), { cache, extra })
    const [routes, stops] = await Promise.all([staticIndex(env, request, '/routes-index.json'), staticIndex(env, request, '/paradas-index.json')])
    const html = detail(event, routes, ASSETS, now).replace(/<\/main>(?![\s\S]*<\/main>)/, `${nearbyStopsBlock(event, stops)}</main>`)
    return respond(request, 200, html, { cache, extra })
  } catch {
    if (json) return respond(request, 503, JSON.stringify({ error: 'Agenda temporalmente no disponible' }), { type: 'application/json; charset=utf-8', extra: { 'Retry-After': '60' } })
    if (xml) return respond(request, 503, '', { type: 'application/xml; charset=utf-8', extra: { 'Retry-After': '60' } })
    return respond(request, 503, shell({
      title: 'Agenda temporalmente no disponible | YuuBus',
      description: 'No pudimos actualizar la agenda. Intenta nuevamente en unos minutos.',
      canonical: 'https://www.yuubus.com/eventos/',
      assets: ASSETS,
      robots: 'noindex, follow',
      body: '<main id="contenido" class="event-page event-directory-hero"><h1>No pudimos cargar la agenda.</h1><p>Intenta nuevamente en unos minutos.</p><a href="/">Volver al inicio</a></main>',
    }), { extra: { 'Retry-After': '60' } })
  }
}

export function isEventPath(pathname) {
  return /^\/eventos(?:\/|$)/.test(pathname) || pathname === '/events-preview.json' || pathname === '/sitemap-eventos.xml'
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (isEventPath(pathname)) return handleEvents(request, env)
    return env.ASSETS.fetch(request)
  },
}
