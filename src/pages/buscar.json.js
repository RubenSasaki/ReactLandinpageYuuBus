import { getSiteData } from '../lib/site-data.mjs'
import { cleanName, titleCase } from '../lib/catalog.mjs'
// Índice ligero para el buscador de la portada: rutas, paradas principales y lugares.
export async function GET() {
  const { routes, hubs, places } = await getSiteData()
  const items = [
    ...routes.map((r) => ({ t: 'Ruta', n: `${r.code}${cleanName(r) ? ' ' + titleCase(cleanName(r)) : ''} · ${titleCase(r.origin)} → ${titleCase(r.destination)}`, u: `/rutas/${r.slug}/` })),
    ...hubs.map((h) => ({ t: 'Parada', n: h.title, u: `/paradas/${h.slug}/` })),
    ...places.map((p) => ({ t: 'Lugar', n: p.name, u: `/como-llegar/${p.slug}/` })),
  ]
  return Response.json(items)
}
