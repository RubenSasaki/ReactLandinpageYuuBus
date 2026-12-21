import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalog, systemLabel, displayCode, titleCase, routeTitle, routeDescription, cleanName, feedBase, routeSlug, versionDate, inkFor } from '../src/lib/catalog.mjs'

const now = new Date('2026-12-18T18:00:00Z')
const entry = (id, extra = {}) => ({ id, version: 'fixture', nombre: 'Fixture', color: '#23605B', activa: true, temporal: false, ...extra })
const doc = (id, extra = {}) => ({
  id, nombre: 'UXACHA', origen: 'GUADALUPE VICTORIA', destino: 'COLONIA LA SOLEDAD', tipo: 'binnibus',
  paradas: [
    { id: `${id}_IDA_01`, nombre: 'CUAUHTÉMOC', lat: 17.07, lng: -96.72 },
    { id: `${id}_IDA_02`, nombre: 'ASILO', lat: 17.08, lng: -96.73 },
    { id: `${id}_IDA_03`, nombre: '10 DE MARZO', lat: 17.09, lng: -96.74 },
    { id: `${id}_REG_01`, nombre: 'REGRESO', lat: 17.09, lng: -96.74 },
  ],
  trayecto: [[17.07, -96.72], [17.09, -96.74]], trayectosPorSegmento: {}, ...extra,
})
const places = { type: 'FeatureCollection', features: [
  { type: 'Feature', geometry: { type: 'Point', coordinates: [-96.725, 17.06] }, properties: { id: 'PL_ZOCALO', nombre: 'Zócalo', categoria: 'zonaUrbana', municipio: 'Oaxaca de Juárez', localidad: 'Oaxaca de Juárez', activo: true } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [-96.7, 17.0] }, properties: { id: 'PL_OFF', nombre: 'Inactivo', categoria: 'cultura', activo: false } },
] }
const reader = (entries, docs = {}) => async (_base, name) =>
  name === 'indice.json' ? { version: 'v-test', generatedAt: '2026-12-01T00:00:00Z', rutas: entries }
    : name === 'lugares.geojson' ? (docs[name] ?? places)
    : (docs[name] ?? doc(name.replace('.json', '')))

test('solo publica rutas activas y dentro de su ventana', async () => {
  const entries = [
    entry('RA07'),
    entry('RA03', { activa: false }),
    entry('RT09', { temporal: true, visibleDesde: '2026-12-01T00:00:00Z', visibleHasta: '2026-12-31T00:00:00Z' }),
    entry('RT10', { temporal: true, visibleDesde: '2027-01-01T00:00:00Z', visibleHasta: '2027-01-31T00:00:00Z' }),
  ]
  const { routes, version } = await loadCatalog({ base: 'x', now, read: reader(entries) })
  assert.deepEqual(routes.map((r) => r.id), ['RA07', 'RT09'])
  assert.equal(version, 'v-test')
})

test('un feed inválido hace fallar el build en vez de publicar un catálogo vacío', async () => {
  await assert.rejects(loadCatalog({ base: 'x', now, read: reader([entry('RA07'), entry('RA07')]) }), /duplicada/)
  await assert.rejects(loadCatalog({ base: 'x', now, read: async () => ({ rutas: [] }) }), /Índice/)
  await assert.rejects(
    loadCatalog({ base: 'x', now, read: reader([entry('RA07')], { 'RA07.json': doc('RA07', { trayecto: [] }) }) }),
    /trayecto/,
  )
})

test('denominación del sistema solo con mapa aprobado', () => {
  // Sin denominación aprobada no se muestra ninguna; con un mapa aprobado, sí.
  assert.equal(systemLabel('citibus'), null)
  assert.equal(systemLabel('binnibus'), null)
  assert.equal(systemLabel('Binnibús', { binnibus: 'BinniBus' }), 'BinniBus')
  assert.equal(systemLabel('camiòn'), null)
  assert.equal(systemLabel(undefined), null)
})

test('código, título y descripción como los busca la gente', async () => {
  const { routes: [route] } = await loadCatalog({ base: 'x', now, read: reader([entry('RA07')]) })
  assert.equal(displayCode('RA07'), 'RA-07')
  assert.equal(route.code, 'RA-07')
  assert.equal(routeTitle(route), 'Ruta RA-07 Uxacha: Guadalupe Victoria → Colonia La Soledad | YuuBus')
  assert.match(routeDescription(route), /^Recorrido y 4 paradas registradas de la ruta RA-07 en Oaxaca/)
  assert.match(routeDescription(route), /Pasa por Cuauhtémoc, Asilo, 10 de Marzo\.$/)
})

test('nombres que repiten el código no se duplican', () => {
  assert.equal(cleanName({ id: 'RA19', name: 'RA19 NANDÁ' }), 'NANDÁ')
  assert.equal(cleanName({ id: 'RA19', name: 'RA19' }), null)
})

test('tipo oración sin romper siglas ni texto ya escrito a mano', () => {
  assert.equal(titleCase('HOSPITAL ISSSTE'), 'Hospital ISSSTE')
  assert.equal(titleCase('CENTRO DE REHABILITACIÓN DIF'), 'Centro de Rehabilitación DIF')
  assert.equal(titleCase('Yuroo Viguera'), 'Yuroo Viguera')
})

test('un Preview puede leer una rama candidata del feed', () => {
  assert.match(feedBase({ ROUTES_FEED_REF: 'papu/rt01-piloto' }), /rutas_oaxaca-feed\/papu\/rt01-piloto\/rutas\/$/)
  assert.throws(() => feedBase({ ROUTES_FEED_REF: 'main;rm' }), /inválido/)
  assert.equal(feedBase({ ROUTES_FEED_BASE: '/tmp/feed' }), '/tmp/feed/')
})

test('URL con código y nombre, y la anterior para redirigir', async () => {
  const { routes: [route] } = await loadCatalog({ base: 'x', now, read: reader([entry('RA07', { version: '2026-07-08-120' })]) })
  assert.equal(route.slug, 'ra07-uxacha')
  assert.equal(route.legacySlug, 'ra-07')
  assert.equal(route.updated, '2026-07-08')
  assert.equal(routeSlug({ id: 'RC01', name: 'DUGUE' }), 'rc01-dugue')
  assert.equal(routeSlug({ id: 'RT02', name: 'YII GAP' }), 'rt02-yii-gap')
  assert.equal(routeSlug({ id: 'RA19', name: 'RA19' }), 'ra19')
})

test('fecha de actualización solo si la versión trae una fecha', () => {
  assert.equal(versionDate('2026-07-07-114'), '2026-07-07')
  assert.equal(versionDate('fixture'), null)
  assert.equal(versionDate(undefined), null)
})

test('lugares: solo activos y con coordenadas válidas', async () => {
  const { places: list } = await loadCatalog({ base: 'x', now, read: reader([entry('RA07')]) })
  assert.deepEqual(list.map((p) => p.id), ['PL_ZOCALO'])
  const bad = { features: [{ geometry: { coordinates: [0] }, properties: { id: 'X', nombre: 'X', activo: true } }] }
  await assert.rejects(loadCatalog({ base: 'x', now, read: reader([entry('RA07')], { 'lugares.geojson': bad }) }), /Lugar inválido/)
})

test('texto legible sobre el color de cada ruta', () => {
  assert.equal(inkFor('#2D1B69'), '#FFFFFF')
  assert.equal(inkFor('#E6B34E'), '#111827')
})
