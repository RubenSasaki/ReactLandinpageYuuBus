// Tarifas del Binnibús, las mismas que muestra la app (lib/data/tarifas.dart).
// Fuente: carteles oficiales del Gobierno del Estado de Oaxaca (Secretaría de
// Movilidad) del 16 de diciembre de 2026: red, RA-19, rutas nocturnas RC-14 y
// RC-15, y C-01. Si cambian los carteles, se cambian aquí y en la app.

export const TARIFAS_VIGENCIA = '2026-12-16'
export const TARIFAS_FUENTE = 'Carteles oficiales del Gobierno del Estado de Oaxaca (Secretaría de Movilidad), vigentes desde el 16 de diciembre de 2026.'

// Rutas con servicio nocturno: de las 10 pm a las 3 am, con tarifa propia.
export const RUTAS_NOCTURNAS = new Set(['RC14', 'RC15'])
export const NOCHE = { desde: '10 pm', hasta: '3 am', precio: 15 }

// Tarifa de día de una ruta del Binnibús.
export function tarifaRuta(id) {
  const ruta = String(id).trim().toUpperCase()
  const base = ruta === 'RA19'
    ? { general: 20, preferencial: 10 }
    : { general: 10, preferencial: 5 }
  return { ...base, nocturna: RUTAS_NOCTURNAS.has(ruta) ? NOCHE : null }
}

// Texto corto para tarjetas: «$10», «$20», «$10 · $15 de noche».
export function tarifaCorta(id) {
  const t = tarifaRuta(id)
  return t.nocturna ? `$${t.general} · $${t.nocturna.precio} de noche` : `$${t.general}`
}

// Renglones del desglose para la página de una ruta.
export function desgloseTarifa(id) {
  const t = tarifaRuta(id)
  const filas = [
    { quien: 'General', precio: `$${t.general}`, nota: 'En efectivo o con tarjeta Binnibús' },
    { quien: 'Estudiante o persona adulta mayor', precio: `$${t.preferencial}`, nota: 'Con su tarjeta Binnibús' },
    { quien: 'Persona con discapacidad', precio: 'Gratis', nota: 'Con su tarjeta Binnibús' },
  ]
  if (t.nocturna) {
    filas.push({ quien: `De noche (${t.nocturna.desde} a ${t.nocturna.hasta})`, precio: `$${t.nocturna.precio}`, nota: 'Para todos, sin descuentos; gratis con tarjeta para personas con discapacidad' })
  }
  return filas
}
