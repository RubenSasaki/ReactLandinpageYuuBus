// Trazabilidad para Dev y PAPU PRO: cómo se agrupan los registros del catálogo
// (uno por ruta, sentido y orden, p. ej. RA07_IDA_05) en paradas físicas de la web.
// Los identificadores del catálogo se listan tal cual; la web nunca los cambia.
import { getSiteData } from '../../lib/site-data.mjs'
import { HUB_MIN_ROUTES } from '../../lib/network.mjs'

export async function GET() {
  const { clusters, hubByStop, routes, version } = await getSiteData()
  const registros = routes.reduce((n, r) => n + r.stops.length, 0)
  const paradas = clusters.map((c) => {
    const hub = hubByStop.get(c.stopIds[0])
    return {
      nombre: c.name,
      lat: Number(c.lat.toFixed(6)),
      lng: Number(c.lng.toFixed(6)),
      rutas: [...new Set(c.routes.map((r) => r.routeId))].sort(),
      registros: c.stopIds,
      pagina: hub ? `/paradas/${hub.slug}/` : null,
    }
  })
  return Response.json({
    feed: version ?? null,
    regla: `Registros con el mismo nombre a menos de 120 m, o cualquier nombre a menos de 25 m, son la misma parada física. Tiene página la parada donde coinciden ${HUB_MIN_ROUTES} o más rutas.`,
    registrosDelCatalogo: registros,
    paradasFisicas: paradas.length,
    conPagina: paradas.filter((p) => p.pagina).length,
    paradas,
  })
}
