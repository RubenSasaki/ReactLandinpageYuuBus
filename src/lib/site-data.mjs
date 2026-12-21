// Todo lo que las páginas necesitan, calculado una vez por build.
import { getCatalog } from './catalog.mjs'
import { buildStopClusters, buildStopHubs, placeAccess, hubByStopId } from './network.mjs'

let cache
export function getSiteData() {
  cache ??= getCatalog().then((catalog) => {
    const clusters = buildStopClusters(catalog.routes)
    const hubs = buildStopHubs(catalog.routes, catalog.places)
    const places = placeAccess(catalog.places, catalog.routes, hubs)
    const routesById = new Map(catalog.routes.map((r) => [r.id, r]))
    return { ...catalog, clusters, hubs, places, routesById, hubByStop: hubByStopId(hubs) }
  })
  return cache
}
