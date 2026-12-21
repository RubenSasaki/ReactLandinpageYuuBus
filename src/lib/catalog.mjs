// Catálogo de rutas leído UNA vez por build desde el feed aprobado.
// Si el feed no valida, el build falla y la versión publicada anterior sigue en línea.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  entryIsVisible,
  publishedRouteColor,
  validateRouteDocument,
  mapWithConcurrency,
  ROUTE_ID_PATTERN,
} from './route-contract.mjs'

// URL base del feed (termina en /rutas/) o carpeta local con indice.json.
// ROUTES_FEED_REF permite que un Preview lea una rama candidata sin tocar main.
const DEFAULT_REF = 'main'
export function feedBase(env = process.env) {
  if (env.ROUTES_FEED_BASE) return env.ROUTES_FEED_BASE.replace(/\/?$/, '/')
  const ref = env.ROUTES_FEED_REF || DEFAULT_REF
  if (!/^[A-Za-z0-9._\/-]{1,100}$/.test(ref)) throw Error('ROUTES_FEED_REF inválido')
  return `https://raw.githubusercontent.com/RubenSasaki/rutas_oaxaca-feed/${ref}/rutas/`
}

const MAX_BYTES = 5_000_000

async function readSource(base, name) {
  if (/^https:\/\//.test(base)) {
    const response = await fetch(base + name, { redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw Error(`Feed ${name}: HTTP ${response.status}`)
    const text = await response.text()
    if (text.length > MAX_BYTES) throw Error(`Feed ${name}: demasiado grande`)
    return JSON.parse(text)
  }
  const text = await readFile(path.join(base, name), 'utf8')
  if (text.length > MAX_BYTES) throw Error(`Feed ${name}: demasiado grande`)
  return JSON.parse(text)
}

// Denominación pública del sistema (CityBus, BinniBus u otra): pendiente de decisión del
// CEO y PAPU PRO. Mientras tanto la web no muestra ninguna y conserva el valor editorial
// del feed (`tipo`) sin tocarlo. La app 1.1.0 agrupa `citibus` y `binnibus` como «Binnibús».
// Para activarla, llenar este mapa con la denominación aprobada: no hay que tocar páginas.
export const SYSTEMS = {}
export function systemLabel(tipo, systems = SYSTEMS) {
  if (typeof tipo !== 'string') return null
  const key = tipo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  return systems[key] ?? null
}

// RA07 -> RA-07, como se nombran las rutas en la calle y en la prensa.
export function displayCode(id) {
  return id.replace(/^([A-Z]+)(\d+)$/, '$1-$2')
}

// Algunos nombres del feed repiten el código («RA19 NANDÁ»).
export function cleanName(route) {
  const name = route.name.replace(new RegExp(`^${route.id}\\s+`, 'i'), '').trim()
  return name && name !== route.id ? name : null
}

// Slug con código y nombre, como en el brief C19: /rutas/rc01-dugue/.
export function slugify(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '')
}
export function routeSlug(route) {
  const name = cleanName(route)
  const words = name ? slugify(name) : ''
  return words ? `${route.id.toLowerCase()}-${words}` : route.id.toLowerCase()
}

// «2026-07-07-114» -> 2026-07-07. Sin fecha reconocible no se inventa una.
export function versionDate(version) {
  const match = typeof version === 'string' ? version.match(/^(\d{4}-\d{2}-\d{2})/) : null
  if (!match) return null
  const date = new Date(`${match[1]}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : match[1]
}

export async function loadCatalog({ base = feedBase(), now = new Date(), read = readSource } = {}) {
  const index = await read(base, 'indice.json')
  if (!Array.isArray(index?.rutas) || !index.rutas.length || index.rutas.length > 300) {
    throw Error('Índice de rutas inválido')
  }
  const ids = new Set()
  const entries = index.rutas.map((entry) => {
    if (!entry || !ROUTE_ID_PATTERN.test(entry.id) || ids.has(entry.id) ||
        typeof entry.activa !== 'boolean' || typeof entry.temporal !== 'boolean') {
      throw Error(`Ruta inválida o duplicada: ${entry?.id}`)
    }
    ids.add(entry.id)
    entryIsVisible(entry, now)
    return { ...entry, color: publishedRouteColor(entry.id, entry.color) }
  })
  const visible = entries.filter((entry) => entryIsVisible(entry, now))
  const routes = await mapWithConcurrency(visible, 6, async (entry) => {
    const document = await read(base, `${entry.id}.json`)
    const route = validateRouteDocument(document, entry)
    // route.slug (ra-07) queda como URL anterior para redirigir a la nueva.
    return {
      ...route,
      legacySlug: route.slug,
      slug: routeSlug(route),
      tipo: typeof document.tipo === 'string' ? document.tipo : null,
      system: systemLabel(document.tipo),
      code: displayCode(route.id),
      updated: versionDate(entry.version) ?? versionDate(index.generatedAt?.slice(0, 10)),
    }
  })
  routes.sort((a, b) => a.id.localeCompare(b.id, 'es'))
  const slugs = new Set(routes.map((r) => r.slug))
  if (slugs.size !== routes.length) throw Error('Dos rutas producen la misma URL')
  const places = await loadPlaces(base, read)
  return {
    places,
    version: typeof index.version === 'string' ? index.version : null,
    generatedAt: typeof index.generatedAt === 'string' ? index.generatedAt : null,
    routes,
  }
}

// Lugares del feed (places/lugares.geojson, junto a rutas/). Si el archivo falta,
// la web sigue con rutas y paradas; si existe y está mal formado, el build falla.
async function loadPlaces(base, read) {
  const placesBase = base.replace(/rutas\/?$/, 'places/')
  let geo
  try {
    geo = await read(placesBase, 'lugares.geojson')
  } catch (error) {
    if (/HTTP 404|ENOENT/.test(String(error?.message ?? error))) return []
    throw error
  }
  if (!Array.isArray(geo?.features)) throw Error('lugares.geojson inválido')
  const ids = new Set()
  return geo.features.filter((f) => f?.properties?.activo === true).map((f) => {
    const p = f.properties
    const [lng, lat] = f.geometry?.coordinates ?? []
    if (typeof p.id !== 'string' || ids.has(p.id) || typeof p.nombre !== 'string' ||
        !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw Error(`Lugar inválido: ${p?.id}`)
    }
    ids.add(p.id)
    return { id: p.id, name: p.nombre.trim(), category: p.categoria, municipality: p.municipio, locality: p.localidad, lat, lng }
  })
}

let cache
// Astro llama varias páginas en el mismo build; el feed se descarga una sola vez.
export function getCatalog() {
  cache ??= loadCatalog()
  return cache
}

export function routePreview(routes) {
  const featured = ['RC03', 'RA08', 'RT01', 'RA02'].map((id) => routes.find((r) => r.id === id)).filter(Boolean)
  for (const route of routes) if (featured.length < 4 && !featured.includes(route)) featured.push(route)
  return featured.map(({ id, slug, name, origin, destination, stopCount, color }) => ({ id, slug, name, origin, destination, stopCount, color }))
}

export function routeTitle(route) {
  const name = cleanName(route)
  return `Ruta ${route.code}${name ? ` ${titleCase(name)}` : ''}: ${titleCase(route.origin)} → ${titleCase(route.destination)} | YuuBus`
}

export function routeDescription(route) {
  const outbound = route.stops.filter((stop) => !stop.id.includes('_REG_'))
  const pick = outbound.length >= 3
    ? [outbound[0], outbound[Math.floor(outbound.length / 2)], outbound.at(-1)]
    : outbound
  const via = pick.map((stop) => titleCase(stop.name)).join(', ')
  const system = route.system ? ` (${route.system})` : ''
  return `Recorrido y ${route.stopCount} paradas registradas de la ruta ${route.code}${system} en Oaxaca, de ${titleCase(route.origin)} a ${titleCase(route.destination)}. Pasa por ${via}.`
}

// Los orígenes del feed vienen en MAYÚSCULAS; en títulos se leen mejor en tipo oración.
const KEEP_UPPER = new Set(['ADO', 'DIF', 'ISSSTE', 'IMSS', 'CRIT', 'UABJO', 'IEEPO', 'COBAO', 'CBTIS', 'II', 'III'])
// Solo preposiciones y conjunciones: «La Soledad» o «El Rosario» son nombres propios.
const LOWER = new Set(['de', 'del', 'y', 'a', 'al', 'en'])
export function titleCase(text) {
  if (text !== text.toUpperCase()) return text
  return text.toLowerCase().split(/(\s+)/).map((word, index) => {
    const upper = word.toUpperCase()
    if (KEEP_UPPER.has(upper.replace(/[.,]/g, ''))) return upper
    if (index > 0 && LOWER.has(word)) return word
    return word.charAt(0).toUpperCase() + word.slice(1)
  }).join('')
}

// Texto negro o blanco sobre el color de la ruta, el que dé más contraste.
export function inkFor(hex) {
  const value = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#2D1B69'
  const channel = (i) => {
    const c = parseInt(value.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.05) ? '#FFFFFF' : '#111827'
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function humanDate(iso) {
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTHS[m - 1]} de ${y}`
}
