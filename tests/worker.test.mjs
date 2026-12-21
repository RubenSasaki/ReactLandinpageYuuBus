import test from 'node:test'
import assert from 'node:assert/strict'
import { handleEvents, loadEvents, cached, isEventPath } from '../worker/index.mjs'

const now = new Date('2026-12-18T18:00:00Z')
const event = (extra = {}) => ({
  id: 'fixture-1', slug: 'feria-prueba-2026-12-18-fixture-1', title: 'Feria de prueba', venue: 'Zócalo', description: 'Solo prueba',
  start: '2026-12-18T16:00:00Z', end: '2026-12-19T02:00:00Z', startDate: '2026-12-18', endDate: '2026-12-18',
  category: 'Ferias', routes: ['RA07'], image: null, imageAlt: 'x', coordinates: { lat: 17.0606, lng: -96.7254 }, free: true, price: null,
  audience: null, adultOnly: null, address: null, municipality: null, source: null, ...extra,
})
const finished = event({ id: 'old', slug: 'evento-viejo-2026-12-01-old', start: '2026-12-01T16:00:00Z', end: '2026-12-01T20:00:00Z', startDate: '2026-12-01', endDate: '2026-12-01' })
const env = { ASSETS: { fetch: async (url) => new URL(url).pathname === '/paradas-index.json'
  ? Response.json([{ slug: 'cuauhtemoc', title: 'Cuauhtémoc', lat: 17.0601, lng: -96.7251, codes: ['RC-01', 'RT-01'] }, { slug: 'lejos', title: 'Lejos', lat: 17.2, lng: -96.9, codes: ['RA-02'] }])
  : Response.json([{ id: 'RA07', slug: 'ra07-uxacha', color: '#123456', origin: 'A', destination: 'B' }]) } }
const ok = async () => ({ value: [event(), finished], fetchedAt: now.getTime(), stale: false })
const call = (path, opts = {}) => handleEvents(new Request(`https://www.yuubus.com${path}`, opts), env, { load: ok, clock: () => now })

test('agenda y detalle se sirven con caché corta', async () => {
  const list = await call('/eventos/')
  assert.equal(list.status, 200)
  assert.match(await list.text(), /Feria de prueba/)
  assert.match(list.headers.get('Cache-Control'), /s-maxage=\d+/)
  const detail = await call('/eventos/feria-prueba-2026-12-18-fixture-1/')
  assert.equal(detail.status, 200)
  const html = await detail.text()
  assert.match(html, /\/rutas\/ra07-uxacha\//)
  assert.match(html, /\/paradas\/cuauhtemoc\//, 'muestra paradas principales cercanas al recinto')
  assert.doesNotMatch(html, /\/paradas\/lejos\//)
  assert.doesNotMatch(html, /App Store/)
})

test('evento terminado se muestra «Finalizado» sin indexar; uno inexistente da 404', async () => {
  const old = await call('/eventos/evento-viejo-2026-12-01-old/')
  assert.equal(old.status, 200)
  const html = await old.text()
  assert.match(html, /Finalizado/)
  assert.match(html, /<meta name="robots" content="noindex, follow">/)
  assert.equal((await call('/eventos/no-existe/')).status, 404)
})

test('sin barra final redirige a la URL canónica', async () => {
  const response = await call('/eventos')
  assert.equal(response.status, 301)
  assert.equal(response.headers.get('Location'), 'https://www.yuubus.com/eventos/')
})

test('vista previa y sitemap solo con eventos vigentes', async () => {
  const preview = await (await call('/events-preview.json')).json()
  assert.deepEqual(preview.events.map((e) => e.id), ['fixture-1'])
  const xml = await (await call('/sitemap-eventos.xml')).text()
  assert.match(xml, /feria-prueba-2026-12-18-fixture-1/)
  assert.doesNotMatch(xml, /evento-viejo/)
})

test('si Supabase falla en frío responde 503, nunca una agenda vacía', async () => {
  const response = await handleEvents(new Request('https://www.yuubus.com/eventos/'), env, { load: async () => { throw Error('down') }, clock: () => now })
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('Retry-After'), '60')
})

test('HEAD sin cuerpo y otros métodos rechazados', async () => {
  const head = await call('/eventos/', { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
  assert.equal((await call('/eventos/', { method: 'POST' })).status, 405)
})

test('configuración pública obligatoria', async () => {
  await assert.rejects(loadEvents({}, async () => { throw Error('no debe llamar') }), /Missing public Supabase/)
  await assert.rejects(loadEvents({ EVENTS_SUPABASE_URL: 'https://abc.supabase.co', EVENTS_SUPABASE_PUBLISHABLE_KEY: 'service_role' }), /Missing public Supabase/)
})

test('caché: una sola descarga simultánea y respaldo acotado', async () => {
  let time = 1, calls = 0, fail = false
  const get = cached(async () => { calls++; if (fail) throw Error('offline'); return [calls] }, { clock: () => time })
  await Promise.all([get(), get()]); assert.equal(calls, 1)
  time = 60_002; assert.deepEqual((await get()).value, [2])
  fail = true; time = 120_003; assert.equal((await get()).stale, true)
  time = 500_000; await assert.rejects(get(), /offline/)
})

test('el Worker solo atiende rutas de eventos', () => {
  assert.ok(isEventPath('/eventos/'))
  assert.ok(isEventPath('/sitemap-eventos.xml'))
  assert.ok(!isEventPath('/rutas/ra-07/'))
  assert.ok(!isEventPath('/eventosfalsos'))
})
