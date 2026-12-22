import base from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { detail } from '../worker/event-render.mjs'
import { vigencia, paradasDelEvento, lugarGuia, eventosCerca } from '../worker/event-piloto.mjs'
import { reducirPortada, OG_MAX_BYTES } from '../src/lib/og-eventos.mjs'
import sharp from 'sharp'
import { primavera, rabanos, empanada } from './fixtures/eventos-piloto.mjs'

// Índice real del último build (npm run build antes de las pruebas del piloto).
const archivo = new URL('../dist/eventos-guia.json', import.meta.url)
const guia = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : null
// Sin build previo estas pruebas se omiten; npm run verify las corre después del build.
const test = (nombre, fn) => base(nombre, { skip: guia ? false : 'requiere npm run build' }, fn)
const hoy = new Date('2026-12-21T20:00:00Z')
const meta = (html, attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1]
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])).find((x) => x['@type'] === 'Event')

test('vigencia: varios días en curso destaca el cierre; un día muestra día y hora', () => {
  assert.equal(vigencia(primavera, hoy).destacado, 'Hasta el 6 de enero')
  assert.equal(vigencia(primavera, hoy).rango, 'Del 30 de noviembre de 2026 al 6 de enero de 2027')
  assert.equal(vigencia(empanada, hoy).destacado, 'Del 23 al 27 de diciembre')
  assert.equal(vigencia(empanada, hoy).rango, 'Del 23 al 27 de diciembre de 2026')
  assert.equal(vigencia(rabanos, hoy).destacado, 'Miércoles 23 de diciembre · 15:00 h')
  assert.equal(vigencia(primavera, new Date('2027-01-08T12:00:00Z')).destacado, 'Terminó el 6 de enero')
})

test('Parque Primavera: título, descripción, vigencia y RA-18 Nave’e · Acceso Sur', () => {
  const html = detail(primavera, [], hoy, '', guia)
  assert.match(html, /<title>Festival Navideño 2026 en Parque Primavera, Oaxaca \| YuuBus<\/title>/)
  assert.equal(meta(html, 'name', 'description'), guia.piloto[primavera.id].descripcion)
  assert.equal(meta(html, 'property', 'og:description'), guia.piloto[primavera.id].descripcion)
  assert.match(html, /<p class="vigencia">Hasta el 6 de enero<\/p>/)
  assert.match(html, /24 y el 25 de diciembre: sin confirmar/)
  assert.match(html, /href="\/rutas\/ra18-nave-e\/#RA18_IDA_26">RA-18 Nave’e<\/a><span><strong>Acceso Sur<\/strong> · parada registrada a 230 m, en ida y regreso/)
  assert.match(html, /href="\/como-llegar\/parque-primavera-oaxaquena\/">Guía del lugar: Parque Primavera Oaxaqueña/)
  assert.match(html, /No confirma que la ruta dé servicio ese día ni a esa hora/)
})

test('Feria de la Empanada: sin parada registrada, lo dice y no inventa conexión', () => {
  const html = detail(empanada, [], hoy, '', guia)
  assert.deepEqual(paradasDelEvento(empanada, guia), [])
  assert.equal(lugarGuia(empanada, guia), null)
  assert.match(html, /Sin parada registrada cerca/)
  const llegar = html.match(/<section class="bloque" id="como-llegar"[\s\S]*?<\/section>/)[0]
  assert.doesNotMatch(llegar, /href="\/rutas\/|href="\/como-llegar\//)
  assert.match(html, /<p class="vigencia">Del 23 al 27 de diciembre<\/p>/)
})

test('Noche de Rábanos: rutas de la ficha con su parada registrada más cercana y guía del Zócalo', () => {
  const filas = paradasDelEvento(rabanos, guia)
  assert.deepEqual(filas.map((f) => f.ruta.id).sort(), ['RA08', 'RA12', 'RC02'])
  assert.ok(filas.every((f) => f.d <= 500))
  assert.equal(lugarGuia(rabanos, guia).slug, 'zocalo')
})

test('schema Event concuerda con lo visible y conserva URL e ID', () => {
  for (const e of [primavera, rabanos, empanada]) {
    const html = detail(e, [], hoy, '', guia)
    const ev = ld(html)
    const h1 = html.match(/<h1>([^<]+)<\/h1>/)[1]
    assert.equal(ev.name, h1.replaceAll('&amp;', '&'))
    assert.equal(ev.url, `https://www.yuubus.com/eventos/${e.slug}/`)
    assert.equal(html.match(/rel="canonical" href="([^"]+)"/)[1], ev.url)
    assert.equal(meta(html, 'property', 'og:url'), ev.url)
    assert.equal(ev.location.name, e.venue)
    assert.equal(Date.parse(ev.startDate), Date.parse(e.start))
    assert.equal(Date.parse(ev.endDate), Date.parse(e.end))
    assert.match(ev.startDate, /-06:00$/)
    assert.ok(e.slug.endsWith(e.id), 'la URL conserva el id del evento')
  }
  assert.equal(ld(detail(primavera, [], hoy, '', guia)).endDate, '2027-01-06T22:00:00-06:00')
})

test('fuera del piloto la ficha no cambia', () => {
  const otro = { ...rabanos, id: '00000000-0000-0000-0000-000000000000', slug: 'otro-00000000-0000-0000-0000-000000000000' }
  const html = detail(otro, [], hoy, '', guia)
  assert.match(html, /<title>Noche de Rábanos 2026 en Oaxaca · 23 de diciembre de 2026 \| YuuBus<\/title>/)
  assert.doesNotMatch(html, /class="vigencia"/)
})

test('eventos-cerca.json: solo piloto vigente, con vigencia', () => {
  const lista = eventosCerca([primavera, rabanos, empanada, { ...rabanos, id: 'x' }], guia, hoy)
  assert.deepEqual(lista.map((e) => e.vigencia), ['Hasta el 6 de enero', 'Miércoles 23 de diciembre · 15:00 h', 'Del 23 al 27 de diciembre'])
  assert.equal(eventosCerca([primavera], guia, new Date('2027-01-08T12:00:00Z')).length, 0)
})

test('textos del piloto: únicos, cortos y sin el nombre completo del recinto en la descripción', () => {
  const vistos = new Set()
  for (const [id, p] of Object.entries(guia.piloto)) {
    assert.ok(`${p.titulo} | YuuBus`.length <= 65, id)
    assert.ok(p.descripcion.length >= 100 && p.descripcion.length <= 160, id)
    assert.ok(!vistos.has(p.descripcion)); vistos.add(p.descripcion)
  }
  for (const e of [primavera, rabanos, empanada]) assert.ok(!guia.piloto[e.id].descripcion.includes(e.venue), e.venue)
})

test('portada para compartir: queda por debajo del límite sin recortar', async () => {
  const ruido = Buffer.alloc(720 * 960 * 3).map(() => Math.floor(Math.random() * 256))
  const pesada = await sharp(ruido, { raw: { width: 720, height: 960, channels: 3 } }).jpeg({ quality: 100 }).toBuffer()
  assert.ok(pesada.length > 500_000)
  const ligera = await reducirPortada(pesada)
  assert.ok(ligera === null || ligera.data.length <= OG_MAX_BYTES)
  const foto = await sharp({ create: { width: 1080, height: 1440, channels: 3, background: '#E8641A' } }).jpeg({ quality: 100 }).toBuffer()
  const r = await reducirPortada(foto)
  assert.equal(r.width, 900); assert.equal(r.height, 1200)
})
