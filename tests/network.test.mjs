import test from 'node:test'
import assert from 'node:assert/strict'
import { buildStopClusters, buildStopHubs, placeAccess, relatedRoutes, distanceM, HUB_MIN_ROUTES } from '../src/lib/network.mjs'

// Tres rutas que comparten la parada «Cuauhtémoc» (coordenadas a menos de 25 m entre sí).
const route = (id, extra = []) => ({ id, slug: id.toLowerCase(), stops: [
  { id: `${id}_IDA_01`, name: 'CUAUHTÉMOC', lat: 17.08302, lng: -96.74380 },
  { id: `${id}_REG_01`, name: 'Cuauhtémoc', lat: 17.08310, lng: -96.74375 },
  ...extra,
] })
const routes = [
  route('RC01', [{ id: 'RC01_IDA_02', name: 'EMILIANO ZAPATA', lat: 17.07, lng: -96.72 }]),
  route('RC02', [{ id: 'RC02_IDA_02', name: 'EMILIANO ZAPATA', lat: 17.10, lng: -96.70 }]),
  route('RT01'),
]

test('una parada física agrupa sus registros de varias rutas y sentidos', () => {
  const [hub] = buildStopHubs(routes)
  assert.equal(hub.slug, 'cuauhtemoc')
  assert.deepEqual(hub.routes.map((r) => r.routeId), ['RC01', 'RC02', 'RT01'])
  assert.deepEqual(hub.routes[0].dirs, ['ida', 'regreso'])
})

test(`solo hay página para paradas con ${HUB_MIN_ROUTES} o más rutas`, () => {
  const hubs = buildStopHubs(routes)
  assert.equal(hubs.length, 1)
  // Mismo nombre a 4 km no se agrupa.
  assert.ok(buildStopClusters(routes).filter((c) => c.name === 'EMILIANO ZAPATA').length === 2)
})

test('nombres repetidos se distinguen por el lugar más cercano', () => {
  const many = ['RA01', 'RA02', 'RA03'].map((id) => ({ id, slug: id, stops: [
    { id: `${id}_IDA_01`, name: 'MORELOS', lat: 17.06, lng: -96.725 },
    { id: `${id}_IDA_02`, name: 'MORELOS', lat: 17.09, lng: -96.76 },
  ] }))
  const places = [{ id: 'P1', name: 'Templo del Carmen Bajo', lat: 17.0605, lng: -96.7255 }]
  const slugs = buildStopHubs(many, places).map((h) => h.slug).sort()
  assert.deepEqual(slugs, ['morelos', 'morelos-templo-del-carmen-bajo'])
})

test('lugares: paradas a menos de 500 m, rutas y tiempo a pie aproximado', () => {
  const hubs = buildStopHubs(routes)
  const [zocalo, lejos] = placeAccess([
    { id: 'P1', name: 'Monumento a la Madre', lat: 17.0835, lng: -96.7440 },
    { id: 'P2', name: 'Monte Albán', lat: 17.0436, lng: -96.7676 },
  ], routes, hubs)
  assert.equal(zocalo.slug, 'monumento-a-la-madre')
  assert.deepEqual(zocalo.routeIds, ['RC01', 'RC02', 'RT01'])
  assert.equal(zocalo.stops[0].hub.slug, 'cuauhtemoc')
  assert.ok(zocalo.stops[0].walkMin >= 1)
  assert.equal(zocalo.conectado, true)
  assert.equal(lejos.conectado, false, 'sin parada cerca no se inventa conexión')
  assert.deepEqual(lejos.stops, [])
  assert.deepEqual(lejos.routeIds, [])
})

test('rutas relacionadas por paradas en común', () => {
  assert.deepEqual(relatedRoutes('RC01', buildStopClusters(routes)).map((r) => r.id), ['RC02', 'RT01'])
})

test('distancia en metros', () => {
  const d = distanceM({ lat: 17.06, lng: -96.725 }, { lat: 17.07, lng: -96.725 })
  assert.ok(d > 1100 && d < 1120)
})
