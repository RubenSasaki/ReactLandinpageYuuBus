// Copia ligera de la portada de cada evento del piloto, solo para compartir (og:image).
// WhatsApp suele omitir la vista previa si la imagen es pesada; las portadas originales pesan
// 400–700 KB. Se descarga la portada publicada, se reduce a 900 px de ancho (sin recortar) y
// se guarda como JPEG. Si la descarga falla en el build, la ficha usa la portada original.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

// Ruta desde la raíz del proyecto, donde corre el build.
const piloto = () => JSON.parse(readFileSync(resolve('src/data/eventos-piloto.json'), 'utf8'))

export const OG_MAX_BYTES = 250_000

export async function reducirPortada(buffer) {
  for (const quality of [80, 72, 64]) {
    const { data, info } = await sharp(buffer).rotate().resize({ width: 900, withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toBuffer({ resolveWithObject: true })
    if (data.length <= OG_MAX_BYTES) return { data, width: info.width, height: info.height }
  }
  return null
}

let memo
export function portadasPiloto(fetcher = fetch) {
  memo ??= (async () => {
    const salida = new Map()
    for (const [id, p] of Object.entries(piloto().eventos)) {
      if (!p.portada?.startsWith('https://')) continue
      try {
        const r = await fetcher(p.portada, { signal: AbortSignal.timeout(15_000) })
        if (!r.ok) throw Error(`HTTP ${r.status}`)
        const img = await reducirPortada(Buffer.from(await r.arrayBuffer()))
        if (img) salida.set(id, img)
      } catch (error) {
        console.warn(`[og-eventos] ${id}: sin copia para compartir (${error.message}); se usa la portada original`)
      }
    }
    return salida
  })()
  return memo
}
