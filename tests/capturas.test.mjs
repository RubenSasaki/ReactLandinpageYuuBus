import test from 'node:test'
import assert from 'node:assert/strict'
import { validarEntrada } from '../src/lib/capturas.mjs'

const buena = { id: 'inicio', plataforma: 'android', archivo: 'android/inicio.webp', pantalla: 'Inicio', alt: 'Pantalla de inicio de YuuBus con Planea tu viaje y Cerca de mí', version: '1.1.0+42', dispositivo: 'Samsung Galaxy', fecha: '2026-12-22', autentica: true }

test('capturas: solo entradas completas y auténticas', () => {
  assert.deepEqual(validarEntrada(buena), [])
  assert.ok(validarEntrada({ ...buena, autentica: false }).length)
  assert.ok(validarEntrada({ ...buena, version: '' }).length, 'exige versión de la app')
  assert.ok(validarEntrada({ ...buena, dispositivo: '' }).length, 'exige dispositivo')
  assert.ok(validarEntrada({ ...buena, plataforma: 'web' }).length)
  assert.ok(validarEntrada({ ...buena, archivo: 'ios/inicio.webp' }).length, 'el archivo debe estar en la carpeta de su plataforma')
  assert.ok(validarEntrada({ ...buena, archivo: 'android/../x.webp' }).length)
})
