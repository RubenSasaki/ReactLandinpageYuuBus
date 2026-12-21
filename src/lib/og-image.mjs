// Imagen para compartir (1200×630) de cada ruta: su recorrido real sobre la paleta del
// Sistema C, con el símbolo de YuuBus. Sin texto rasterizado para no depender de las
// fuentes del servidor de build (rutas relativas a la raíz del proyecto, donde corre el build); el título y la descripción los muestra cada red social.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

const W = 1200, H = 630
const simbolo = readFileSync(resolve('public/brand/yuubus-simbolo.svg'))
const simboloUri = `data:image/svg+xml;base64,${simbolo.toString('base64')}`
const greca = readFileSync(resolve('public/brand/greca-a1.svg'), 'utf8').replaceAll('currentColor', '#E8641A')
const grecaUri = `data:image/svg+xml;base64,${Buffer.from(greca).toString('base64')}`

function proyectar(paths, box) {
  const pts = paths.flat()
  const lat0 = pts.reduce((a, p) => a + p[0], 0) / pts.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xs = pts.map((p) => p[1] * k), ys = pts.map((p) => p[0])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const s = Math.min(box.w / (maxX - minX || 1e-6), box.h / (maxY - minY || 1e-6))
  const ox = box.x + (box.w - (maxX - minX) * s) / 2, oy = box.y + (box.h - (maxY - minY) * s) / 2
  return (path) => path.map((p) => `${(ox + (p[1] * k - minX) * s).toFixed(1)},${(oy + (maxY - p[0]) * s).toFixed(1)}`).join(' ')
}

export function routeOgSvg(route) {
  const paths = [route.outboundPath, route.returnPath].filter((p) => Array.isArray(p) && p.length > 1)
  const box = { x: 470, y: 70, w: 660, h: 460 }
  const toPts = proyectar(paths.length ? paths : [[[0, 0], [0, 1]]], box)
  // Regreso debajo y más tenue; ida encima, como en el diagrama de la página.
  const lineas = paths.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => `<polyline points="${toPts(p)}" fill="none" stroke="#FFFFFF" stroke-width="${i ? 14 : 22}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${toPts(p)}" fill="none" stroke="${route.color}" stroke-width="${i ? 6 : 12}" stroke-linecap="round" stroke-linejoin="round" opacity="${i ? .45 : 1}"/>`).join('')
  const ini = paths[0]?.[0], fin = paths[0]?.at(-1)
  const nodo = (p, fill) => p ? `<circle cx="${toPts([p]).split(',')[0]}" cy="${toPts([p]).split(',')[1]}" r="16" fill="${fill}" stroke="#FFFFFF" stroke-width="7"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#2D1B69"/>
<rect x="430" y="36" width="734" height="528" rx="36" fill="#F7F3EE"/>
<g opacity=".16" fill="none" stroke="#2D1B69" stroke-width="2">${Array.from({ length: 9 }, (_, i) => `<line x1="${470 + i * 82}" y1="60" x2="${470 + i * 82}" y2="540"/>`).join('')}</g>
${lineas}${nodo(ini, '#2D1B69')}${nodo(fin, '#E8641A')}
<rect x="60" y="64" width="300" height="300" rx="56" fill="#FFFFFF" opacity=".08"/>
<image x="84" y="92" width="252" height="237" href="${simboloUri}" xlink:href="${simboloUri}"/>
${[0, 1, 2, 3].map((i) => `<image x="${60 + i * 76}" y="420" width="72" height="72" href="${grecaUri}" xlink:href="${grecaUri}"/>`).join('')}
<rect x="60" y="512" width="300" height="14" rx="7" fill="${route.color}"/>
<rect y="${H - 14}" width="${W}" height="14" fill="#E8641A"/>
</svg>`
}

export async function routeOgPng(route) {
  return sharp(Buffer.from(routeOgSvg(route))).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer()
}
