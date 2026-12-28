import { getSiteData } from '../lib/site-data.mjs'
import { cleanName, titleCase } from '../lib/catalog.mjs'
import { direction } from '../lib/network.mjs'
import { tarifaRuta } from '../lib/tarifas.mjs'

// Datos del planificador web (/planea/): sentidos de cada ruta con sus paradas en
// orden, y lugares y paradas principales para elegir origen y destino. Las
// coordenadas van en enteros (grados × 100 000, ~1 m) para que pese poco.
const e5 = (x) => Math.round(x * 1e5)

export async function GET() {
  const { routes, hubs, places, version } = await getSiteData()
  const nombres = []
  const indice = new Map()
  const nombre = (texto) => {
    const t = titleCase(texto)
    if (!indice.has(t)) { indice.set(t, nombres.length); nombres.push(t) }
    return indice.get(t)
  }
  const r = routes.map((ruta) => {
    const t = tarifaRuta(ruta.id)
    return [ruta.id, ruta.code, cleanName(ruta) ? titleCase(cleanName(ruta)) : '', ruta.color, ruta.slug, t.general, t.nocturna ? t.nocturna.precio : 0]
  })
  const d = []
  routes.forEach((ruta, i) => {
    for (const sentido of ['ida', 'regreso']) {
      const paradas = ruta.stops.filter((s) => direction(s.id) === sentido)
      if (paradas.length < 2) continue
      d.push({
        r: i,
        s: sentido === 'ida' ? 0 : 1,
        h: titleCase(sentido === 'ida' ? ruta.destination : ruta.origin),
        p: paradas.map((s) => [e5(s.lat), e5(s.lng), nombre(s.name)]),
      })
    }
  })
  // Origen y destino: lugares con parada cerca y paradas principales.
  const l = [
    ...places.map((p) => [p.homonimo && p.municipality ? `${p.name}, ${p.municipality}` : p.name, e5(p.lat), e5(p.lng), 'L', p.slug]),
    ...hubs.map((h) => [h.title, e5(h.lat), e5(h.lng), 'P', h.slug]),
  ]
  return Response.json({ v: version, r, d, n: nombres, l })
}
