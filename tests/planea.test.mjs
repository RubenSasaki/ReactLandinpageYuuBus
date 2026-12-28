import test from 'node:test'
import assert from 'node:assert/strict'
import { preparar, planear, buscarLugar, pasaje, distancia } from '../public/js/planea-motor.js'

// Red de prueba: una ruta norte-sur (A) y una este-oeste (B) que se cruzan en X.
// ~110 m entre paradas consecutivas (0.001° de latitud).
const linea = (desde, paso, n) => Array.from({ length: n }, (_, i) => [Math.round((desde[0] + paso[0] * i) * 1e5), Math.round((desde[1] + paso[1] * i) * 1e5), i])
const datos = {
  v: 'prueba',
  r: [['RA01', 'RA-01', 'Norte', '#ff0000', 'ra01-norte', 10, 0], ['RC01', 'RC-01', 'Este', '#0000ff', 'rc01-este', 10, 15]],
  n: Array.from({ length: 20 }, (_, i) => `P${i}`),
  d: [
    { r: 0, s: 0, h: 'Sur', p: linea([17.10, -96.72], [-0.001, 0], 20) },
    { r: 1, s: 0, h: 'Oriente', p: linea([17.09, -96.73], [0, 0.001], 20) },
  ],
  l: [['Zócalo', 1709000, -9672000, 'L', 'zocalo'], ['Central de Abastos', 1705000, -9675000, 'L', 'central-de-abastos'], ['Parada Cuauhtémoc', 1710000, -9672000, 'P', 'cuauhtemoc']],
}
const red = preparar(datos)

test('planea: viaje directo en el sentido correcto', () => {
  const [v] = planear(red, [17.0995, -96.72], [17.085, -96.72])
  assert.equal(v.tipo, 'directo')
  assert.equal(v.tramos[0].sentido.ruta.id, 'RA01')
  assert.ok(v.tramos[0].desde < v.tramos[0].hasta)
  // En contra del sentido no hay directo (A sólo va de norte a sur).
  assert.ok(planear(red, [17.085, -96.72], [17.0995, -96.72]).every((x) => x.tipo !== 'directo'))
})

test('planea: un transbordo en el cruce, con dos pasajes', () => {
  const v = planear(red, [17.0995, -96.72], [17.09, -96.712]).find((x) => x.tipo === 'transbordo')
  assert.ok(v, 'hay transbordo')
  assert.deepEqual(v.tramos.map((t) => t.sentido.ruta.id), ['RA01', 'RC01'])
  assert.ok(v.pieTransbordo <= 300)
  assert.equal(pasaje(v), 20)
  assert.equal(pasaje(v, true), 25) // de noche la RC-01 de prueba cobra 15
})

test('planea: cerca se camina y lejos de todo no se inventa un camión', () => {
  assert.equal(planear(red, [17.0995, -96.72], [17.0985, -96.7205])[0].tipo, 'pie')
  assert.deepEqual(planear(red, [16.9, -96.9], [16.95, -96.95]), [])
})

test('planea: buscar lugares sin acentos', () => {
  assert.equal(buscarLugar(red, 'zocalo')[0].slug, 'zocalo')
  assert.equal(buscarLugar(red, 'abastos central')[0].slug, 'central-de-abastos')
  assert.equal(buscarLugar(red, '').length, 0)
  assert.ok(Math.abs(distancia([17.1, -96.72], [17.099, -96.72]) - 111) < 2)
})
