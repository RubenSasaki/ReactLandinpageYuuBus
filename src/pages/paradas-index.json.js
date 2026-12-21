import { getSiteData } from '../lib/site-data.mjs'
// Paradas principales para que el Worker de eventos muestre las cercanas a cada recinto.
export async function GET() {
  const { hubs, routesById } = await getSiteData()
  return Response.json(hubs.map((h) => ({
    slug: h.slug, title: h.title, lat: Number(h.lat.toFixed(6)), lng: Number(h.lng.toFixed(6)),
    codes: h.routes.map((r) => routesById.get(r.routeId)?.code).filter(Boolean),
  })))
}
