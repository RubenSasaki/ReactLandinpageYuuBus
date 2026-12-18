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

// Nombre del sistema tal como lo indica el feed. Sin dato, no se inventa.
const SYSTEMS = { citibus: 'CityBus', binnibus: 'BinniBus' }
export function systemLabel(tipo) {
  if (typeof tipo !== 'string') return null
  const key = tipo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  return SYSTEMS[key] ?? null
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
    return { ...route, system: systemLabel(document.tipo), code: displayCode(route.id) }
  })
  routes.sort((a, b) => a.id.localeCompare(b.id, 'es'))
  return {
    version: typeof index.version === 'string' ? index.version : null,
    generatedAt: typeof index.generatedAt === 'string' ? index.generatedAt : null,
    routes,
  }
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
