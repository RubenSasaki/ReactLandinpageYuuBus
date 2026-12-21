// Prepara capturas auténticas para la web sin alterar su contenido:
// capturas-originales/<android|ios>/<id>.png  ->  public/capturas/<plataforma>/<id>.webp
// Escala a 720 px de ancho, convierte a WebP y elimina metadatos (EXIF, ubicación).
// Después agrega o actualiza la entrada en src/data/capturas.json (versión, dispositivo, fecha, alt).
import { readdirSync, mkdirSync, existsSync } from 'node:fs'
import sharp from 'sharp'

const ORIGEN = 'capturas-originales'
if (!existsSync(ORIGEN)) {
  console.log(`No hay carpeta ${ORIGEN}/. Coloca ahí las capturas originales (android/ e ios/).`)
  process.exit(0)
}
let n = 0
for (const plataforma of ['android', 'ios']) {
  const dir = `${ORIGEN}/${plataforma}`
  if (!existsSync(dir)) continue
  mkdirSync(`public/capturas/${plataforma}`, { recursive: true })
  for (const f of readdirSync(dir).filter((x) => /\.(png|jpe?g|webp)$/i.test(x))) {
    const id = f.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-')
    const destino = `public/capturas/${plataforma}/${id}.webp`
    const info = await sharp(`${dir}/${f}`).resize({ width: 720, withoutEnlargement: true }).webp({ quality: 82 }).toFile(destino)
    console.log(`${destino}  ${info.width}×${info.height}  ${Math.round(info.size / 1000)} KB`)
    n++
  }
}
console.log(n ? `${n} capturas listas. Registra cada una en src/data/capturas.json.` : 'No se encontraron capturas.')
