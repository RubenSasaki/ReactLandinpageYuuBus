// Todo lo que las páginas necesitan, calculado una vez por build.
import { getCatalog } from './catalog.mjs'
import { buildStopClusters, buildStopHubs, placeAccess, hubByStopId } from './network.mjs'

let cache
export function getSiteData() {
  cache ??= getCatalog().then((catalog) => {
    const clusters = buildStopClusters(catalog.routes)
    const hubs = buildStopHubs(catalog.routes, catalog.places)
    const access = placeAccess(catalog.places, catalog.routes, hubs)
    // Lugares con parada registrada cerca: páginas indexables. El resto: ficha informativa.
    const places = access.filter((p) => p.conectado)
    const placesSinParada = access.filter((p) => !p.conectado)
    const routesById = new Map(catalog.routes.map((r) => [r.id, r]))
    return { ...catalog, clusters, hubs, places, placesSinParada, routesById, hubByStop: hubByStopId(hubs) }
  })
  return cache
}
