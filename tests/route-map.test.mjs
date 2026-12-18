import test from 'node:test'
import assert from 'node:assert/strict'
import { bounds, hasWebGL2, mountRouteMap } from '../src/scripts/route-map.ts'

test('encuadre a partir del trayecto [lat, lng]', () => {
  assert.deepEqual(bounds([[17.1, -96.7], [17.0, -96.8], [17.05, -96.75]]), [[-96.8, 17.0], [-96.7, 17.1]])
})

test('detecta la falta de WebGL2 sin lanzar errores', () => {
  const doc = (ctx) => ({ createElement: () => ({ getContext: () => ctx }) })
  assert.equal(hasWebGL2(doc(null)), false)
  assert.equal(hasWebGL2(doc({})), true)
  assert.equal(hasWebGL2({ createElement: () => { throw Error('x') } }), false)
})

// DOM mínimo para comprobar que sin WebGL2 nunca se queda «Cargando».
function fakeDom(webgl) {
  const el = () => ({ hidden: false, disabled: false, textContent: '', classList: new Set(), listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn } })
  const nodes = {
    '[data-route-map]': el(), '[data-route-map-stage]': el(), '[data-route-map-canvas]': el(),
    '[data-route-map-open]': el(), '[data-route-map-status]': el(),
    '[data-route-map-data]': { textContent: JSON.stringify({ code: 'RA-07', path: [[17, -96], [17.1, -96.1]], stops: [] }) },
  }
  return { nodes, querySelector: (s) => nodes[s], createElement: () => ({ getContext: () => (webgl ? {} : null) }) }
}

test('sin WebGL2: no ofrece el botón y explica qué hacer', () => {
  const dom = fakeDom(false)
  mountRouteMap(dom)
  assert.equal(dom.nodes['[data-route-map-open]'].hidden, true)
  assert.match(dom.nodes['[data-route-map-status]'].textContent, /no puede mostrar el mapa interactivo/)
})

test('con WebGL2: no descarga nada hasta que se toca el botón', () => {
  const dom = fakeDom(true)
  mountRouteMap(dom)
  const button = dom.nodes['[data-route-map-open]']
  assert.equal(button.hidden, false)
  assert.equal(typeof button.listeners.click, 'function')
  assert.equal(dom.nodes['[data-route-map-stage]'].classList.size, 0)
})
