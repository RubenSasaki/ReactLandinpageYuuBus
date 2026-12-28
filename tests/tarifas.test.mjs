import test from 'node:test'
import assert from 'node:assert/strict'
import { tarifaRuta, tarifaCorta, desgloseTarifa } from '../src/lib/tarifas.mjs'
import { uniqueSlugs } from '../src/lib/network.mjs'

test('tarifas: red $10/$5, RA-19 $20/$10, nocturnas $15 de 10 pm a 3 am', () => {
  assert.deepEqual([tarifaRuta('RC01').general, tarifaRuta('RC01').preferencial, tarifaRuta('RC01').nocturna], [10, 5, null])
  assert.deepEqual([tarifaRuta('ra19').general, tarifaRuta('ra19').preferencial], [20, 10])
  assert.equal(tarifaRuta('RC14').nocturna.precio, 15)
  assert.equal(tarifaCorta('RC15'), '$10 · $15 de noche')
  assert.equal(desgloseTarifa('RC14').length, 4)
  assert.equal(desgloseTarifa('RA02').at(-1).precio, 'Gratis')
})

test('lugares homónimos: ninguna URL se repite y la corta queda para el que tiene más rutas', () => {
  const p = (id, municipality, n, conectado = true) => ({ id, name: 'Centro', slug: 'centro', municipality, routeIds: Array(n).fill('X'), conectado })
  const out = uniqueSlugs([p('a', 'Santa Cruz Xoxocotlán', 2), p('b', 'Oaxaca de Juárez', 9), p('c', 'Villa de Etla', 0, false), { id: 'd', name: 'Zócalo', slug: 'zocalo', routeIds: [], conectado: true }])
  assert.deepEqual(out.map((x) => x.slug), ['centro-santa-cruz-xoxocotlan', 'centro', 'centro-villa-de-etla', 'zocalo'])
  assert.equal(out[3].homonimo, undefined)
  assert.equal(new Set(out.map((x) => x.slug)).size, out.length)
})
