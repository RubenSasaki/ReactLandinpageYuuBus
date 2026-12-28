// Red de paradas derivada del catálogo. Nada se inventa: todo sale de las
// coordenadas y los nombres de paradas del feed aprobado.
//
// El feed identifica cada parada dentro de su ruta (RC01_IDA_05). Una misma
// parada física aparece una vez por ruta, así que aquí se agrupan: mismo nombre
// a menos de 120 m, o cualquier nombre a menos de 25 m.
import { slugify, titleCase } from './catalog.mjs'

export const HUB_MIN_ROUTES = 3       // página propia solo si pasan 3 o más rutas
export const PLACE_RADIUS_M = 500     // paradas que se consideran «cerca» de un lugar
export const WALK_M_PER_MIN = 80      // ritmo de caminata para el tiempo aproximado

export function distanceM(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x))
}

const norm = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export const direction = (stopId) => (stopId.includes('_REG_') ? 'regreso' : 'ida')

// Rejilla simple para no comparar 2,600 × 2,600 paradas.
function grid(cell = 0.0015) {
  const cells = new Map()
  const key = (lat, lng) => `${Math.floor(lat / cell)}:${Math.floor(lng / cell)}`
  return {
    add(item) {
      const k = key(item.lat, item.lng)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(item)
    },
    near(lat, lng) {
      const [y, x] = key(lat, lng).split(':').map(Number)
      const out = []
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push(...(cells.get(`${y + dy}:${x + dx}`) ?? []))
      return out
    },
  }
}

export function buildStopClusters(routes) {
  const members = routes.flatMap((route) => route.stops.map((stop) => ({
    ...stop, routeId: route.id, routeSlug: route.slug, dir: direction(stop.id), key: norm(stop.name),
  })))
  // Orden estable: el resultado no depende del orden del feed.
  members.sort((a, b) => a.id.localeCompare(b.id))
  const clusters = []
  const index = grid()
  for (const stop of members) {
    let home = null
    for (const candidate of index.near(stop.lat, stop.lng)) {
      const d = distanceM(stop, candidate)
      if ((candidate.key === stop.key && d < 120) || d < 25) { home = candidate.cluster; break }
    }
    if (!home) { home = { members: [] }; clusters.push(home) }
    home.members.push(stop)
    index.add({ ...stop, cluster: home })
  }
  return clusters.map((cluster) => {
    const m = cluster.members
    const lat = m.reduce((s, x) => s + x.lat, 0) / m.length
    const lng = m.reduce((s, x) => s + x.lng, 0) / m.length
    // Nombre más repetido dentro del grupo.
    const counts = new Map()
    for (const x of m) counts.set(x.name, (counts.get(x.name) ?? 0) + 1)
    const name = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
    const byRoute = new Map()
    for (const x of m) {
      if (!byRoute.has(x.routeId)) byRoute.set(x.routeId, { routeId: x.routeId, routeSlug: x.routeSlug, dirs: new Set(), stopIds: [] })
      const entry = byRoute.get(x.routeId)
      entry.dirs.add(x.dir)
      entry.stopIds.push(x.id)
    }
    const routesHere = [...byRoute.values()]
      .map((r) => ({ ...r, dirs: [...r.dirs].sort() }))
      .sort((a, b) => a.routeId.localeCompare(b.routeId))
    return { name, lat, lng, stopIds: m.map((x) => x.id), routes: routesHere }
  })
}

// Paradas con página propia y slug estable para el mismo feed.
// Si dos paradas comparten nombre (hay varias «Emiliano Zapata»), se distinguen
// por el lugar registrado más cercano: /paradas/emiliano-zapata-plaza-del-valle/.
export function buildStopHubs(routes, places = []) {
  const hubs = buildStopClusters(routes)
    .filter((c) => c.routes.length >= HUB_MIN_ROUTES)
    .sort((a, b) => b.routes.length - a.routes.length || a.name.localeCompare(b.name, 'es') || a.lat - b.lat)
  const nameCount = new Map()
  for (const hub of hubs) nameCount.set(slugify(hub.name), (nameCount.get(slugify(hub.name)) ?? 0) + 1)
  const used = new Set()
  for (const hub of hubs) {
    const base = slugify(hub.name) || 'parada'
    hub.title = titleCase(hub.name)
    hub.landmark = nearbyPlaces(hub, places, 1_500, 1)[0]?.place ?? null
    let slug = base
    // El lugar solo distingue si no es la misma palabra («Plaza del Valle cerca de Plaza del Valle»).
    if (nameCount.get(base) > 1 && hub.landmark && slugify(hub.landmark.name) !== base) {
      slug = `${base}-${slugify(hub.landmark.name)}`
      hub.title = `${titleCase(hub.name)} (cerca de ${hub.landmark.name})`
    }
    let candidate = slug, n = 2
    while (used.has(candidate)) candidate = `${slug}-${n++}`
    used.add(candidate)
    hub.slug = candidate
  }
  return hubs
}

// stopId -> hub, para enlazar desde la lista de paradas de cada ruta.
export function hubByStopId(hubs) {
  const map = new Map()
  for (const hub of hubs) for (const id of hub.stopIds) map.set(id, hub)
  return map
}

export function nearbyPlaces(point, places, radius = PLACE_RADIUS_M, limit = 6) {
  return places
    .map((place) => ({ place, distance: Math.round(distanceM(point, place)) }))
    .filter((x) => x.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
}

// Para cada lugar: paradas registradas a menos de PLACE_RADIUS_M y rutas que paran ahí.
export function placeAccess(places, routes, hubs) {
  const clusters = buildStopClusters(routes)
  const byStop = hubByStopId(hubs)
  return uniqueSlugs(places.map((place) => {
    const stops = clusters
      .map((c) => ({ cluster: c, distance: distanceM(place, c) }))
      .filter((x) => x.distance <= PLACE_RADIUS_M)
      .sort((a, b) => a.distance - b.distance)
    const routeIds = [...new Set(stops.flatMap((s) => s.cluster.routes.map((r) => r.routeId)))].sort()
    return {
      ...place,
      slug: slugify(place.name) || place.id.toLowerCase(),
      stops: stops.slice(0, 6).map(({ cluster, distance }) => ({
        name: titleCase(cluster.name),
        distance: Math.round(distance),
        walkMin: Math.max(1, Math.round(distance / WALK_M_PER_MIN)),
        routeIds: cluster.routes.map((r) => r.routeId),
        hub: byStop.get(cluster.stopIds[0]) ?? null,
      })),
      routeIds,
      // Sin parada registrada a menos de PLACE_RADIUS_M no se inventa una conexión.
      conectado: stops.length > 0,
    }
  }))
}

// Lugares con el mismo nombre en municipios distintos («Centro», «Benito Juárez»):
// el que tiene más rutas cerca conserva la URL corta y los demás llevan el municipio,
// para que ninguna página pise a otra. `homonimo` agrega el municipio al título.
export function uniqueSlugs(places) {
  const groups = new Map()
  for (const p of places) (groups.get(p.slug) ?? groups.set(p.slug, []).get(p.slug)).push(p)
  const used = new Set()
  const out = new Map()
  for (const [base, group] of groups) {
    if (group.length === 1) { used.add(base); continue }
    const ranked = [...group].sort((a, b) => Number(b.conectado) - Number(a.conectado) ||
      b.routeIds.length - a.routeIds.length || (a.municipality ?? '').localeCompare(b.municipality ?? '', 'es') || a.id.localeCompare(b.id))
    ranked.forEach((p, i) => {
      let slug = i === 0 ? base : [base, slugify(p.municipality ?? '')].filter(Boolean).join('-')
      let candidate = slug, n = 2
      while (used.has(candidate) || (candidate !== base && groups.has(candidate))) candidate = `${slug}-${n++}`
      used.add(candidate)
      out.set(p, { slug: candidate, homonimo: true })
    })
  }
  return places.map((p) => out.has(p) ? { ...p, ...out.get(p) } : p)
}

// Rutas que comparten paradas con una ruta, ordenadas por paradas en común.
export function relatedRoutes(routeId, clusters, limit = 6) {
  const shared = new Map()
  for (const cluster of clusters) {
    if (!cluster.routes.some((r) => r.routeId === routeId)) continue
    for (const r of cluster.routes) if (r.routeId !== routeId) shared.set(r.routeId, (shared.get(r.routeId) ?? 0) + 1)
  }
  return [...shared].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit)
    .map(([id, count]) => ({ id, count }))
}

export const CATEGORY_LABEL = {
  cultura: 'Cultura',
  zonaUrbana: 'Zona urbana',
  institucion: 'Institución',
  mercado: 'Mercado',
}
