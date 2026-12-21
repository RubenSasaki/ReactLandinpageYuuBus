import test from 'node:test'
import assert from 'node:assert/strict'
import { getNegocios, validarNegocio } from '../src/lib/negocios.mjs'

const base = { id: 'cafe-prueba', nombre: 'Café Prueba', categoria: 'cafe', lat: 17.06, lng: -96.72, patrocinado: false, publicado: true }

test('orgánicos y patrocinados se entregan por separado', () => {
  const { organicos, patrocinados, total } = getNegocios({ negocios: [
    base, { ...base, id: 'hotel-pago', nombre: 'Hotel', categoria: 'hospedaje', patrocinado: true }, { ...base, id: 'borrador', publicado: false },
  ] })
  assert.deepEqual(organicos.map((n) => n.id), ['cafe-prueba'])
  assert.deepEqual(patrocinados.map((n) => n.id), ['hotel-pago'])
  assert.equal(total, 2)
})

test('una ficha sin datos mínimos hace fallar el build', () => {
  assert.throws(() => validarNegocio({ ...base, patrocinado: undefined }), /patrocinado/)
  assert.throws(() => validarNegocio({ ...base, web: 'http://inseguro' }), /web/)
})

test('el archivo del repositorio no trae negocios inventados', () => {
  assert.equal(getNegocios().total, 0)
})
