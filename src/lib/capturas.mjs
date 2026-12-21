// Capturas auténticas de la app. Solo se publican las que están en
// src/data/capturas.json, con archivo real, versión, dispositivo y fecha.
// Sin capturas válidas la web no muestra ninguna: nunca simulaciones ni maquetas.
import { readFileSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import sharp from 'sharp'

export const PLATAFORMAS = { android: 'Android', ios: 'iPhone' }
const FORMATOS = ['webp', 'avif', 'png', 'jpeg']
const MAX_BYTES = 450_000
// Rutas desde la raíz del proyecto (donde corre el build).
const MANIFIESTO = resolve('src/data/capturas.json')
const PUBLIC = resolve('public/capturas')

export function validarEntrada(c) {
  const errores = []
  if (!/^[a-z0-9-]{2,40}$/.test(c?.id ?? '')) errores.push('id')
  if (!PLATAFORMAS[c?.plataforma]) errores.push('plataforma (android o ios)')
  if (typeof c?.archivo !== 'string' || !c.archivo.startsWith(`${c.plataforma}/`) || c.archivo.includes('..')) errores.push('archivo (dentro de public/capturas/<plataforma>/)')
  if (typeof c?.pantalla !== 'string' || c.pantalla.trim().length < 3) errores.push('pantalla')
  if (typeof c?.alt !== 'string' || c.alt.trim().length < 20) errores.push('alt (describe lo que se ve, 20+ caracteres)')
  if (!/^\d+\.\d+\.\d+/.test(c?.version ?? '')) errores.push('version (p. ej. 1.1.0+42)')
  if (typeof c?.dispositivo !== 'string' || c.dispositivo.trim().length < 3) errores.push('dispositivo')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c?.fecha ?? '')) errores.push('fecha (AAAA-MM-DD)')
  if (c?.autentica !== true) errores.push('autentica: true (captura real del dispositivo, sin edición de contenido)')
  return errores
}

let memo
export async function getCapturas() {
  if (memo) return memo
  const { capturas = [] } = JSON.parse(readFileSync(MANIFIESTO, 'utf8'))
  const ids = new Set()
  const salida = []
  for (const c of capturas) {
    const errores = validarEntrada(c)
    const clave = `${c?.plataforma}/${c?.id}`
    if (ids.has(clave)) errores.push('id repetido en la misma plataforma')
    ids.add(clave)
    if (errores.length) throw Error(`capturas.json, ${clave}: falta o es inválido ${errores.join(', ')}`)
    const archivo = join(PUBLIC, c.archivo)
    let bytes
    try { bytes = statSync(archivo).size } catch { throw Error(`capturas.json, ${clave}: no existe public/capturas/${c.archivo}`) }
    if (bytes > MAX_BYTES) throw Error(`capturas.json, ${clave}: pesa ${Math.round(bytes / 1000)} KB; usa npm run capturas (máx. ${MAX_BYTES / 1000} KB)`)
    const meta = await sharp(archivo).metadata()
    if (!FORMATOS.includes(meta.format)) throw Error(`capturas.json, ${clave}: formato ${meta.format} no admitido`)
    if (meta.height <= meta.width) throw Error(`capturas.json, ${clave}: se esperaba una captura vertical`)
    salida.push({ ...c, src: `/capturas/${c.archivo}`, width: meta.width, height: meta.height, etiqueta: PLATAFORMAS[c.plataforma] })
  }
  memo = salida
  return memo
}

// Una por pantalla, primero Android (la app publicada) y luego iPhone.
export async function capturasPara({ pantallas, max = 3 } = {}) {
  const todas = await getCapturas()
  const elegidas = pantallas ? todas.filter((c) => pantallas.includes(c.id)) : todas
  return elegidas.sort((a, b) => a.plataforma.localeCompare(b.plataforma)).slice(0, max)
}
