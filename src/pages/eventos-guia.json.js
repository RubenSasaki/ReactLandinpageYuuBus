// Índice para las fichas de evento del Worker: lugares con guía «Cómo llegar», rutas con
// sus paradas registradas (identificadores del catálogo tal cual) y textos del piloto.
// Se genera en cada build desde el feed; el Worker no consulta GitHub ni Supabase para esto.
import { getSiteData } from '../lib/site-data.mjs'
import { titleCase } from '../lib/catalog.mjs'
import piloto from '../data/eventos-piloto.json'
import { portadasPiloto } from '../lib/og-eventos.mjs'

export async function GET() {
  const { places, routes } = await getSiteData()
  const ids = new Set(routes.flatMap((r) => r.stops.map((s) => s.id)))
  for (const [evento, p] of Object.entries(piloto.eventos)) {
    for (const s of p.paradas) if (!ids.has(s.id)) throw Error(`eventos-piloto.json (${evento}): la parada ${s.id} no existe en el catálogo`)
  }
  const portadas = await portadasPiloto()
  const eventos = Object.fromEntries(Object.entries(piloto.eventos).map(([id, { portada, ...p }]) => {
    const og = portadas.get(id)
    return [id, { ...p, ...(og ? { og: { url: `/og/eventos/${id}.jpg`, width: og.width, height: og.height } } : {}) }]
  }))
  return Response.json({
    lugares: places.map((p) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng })),
    rutas: routes.map((r) => ({
      id: r.id, code: r.code, nombre: titleCase(r.name.replace(/^[A-Z]+\d+\s*/, '')), slug: r.slug, color: r.color,
      paradas: r.stops.map((s) => [s.id, titleCase(s.name), Number(s.lat.toFixed(6)), Number(s.lng.toFixed(6))]),
    })),
    piloto: eventos,
  })
}
