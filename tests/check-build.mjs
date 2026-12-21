// Revisión del sitio ya compilado (dist/). Falla si algo que importa para
// indexación, peso o cumplimiento se rompe. Uso: npm run build && npm run check:build
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'

const DIST = path.resolve('dist')
const problems = []
const check = (ok, message) => { if (!ok) problems.push(message) }

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await walk(full))
    else out.push(full)
  }
  return out
}

const files = await walk(DIST)
const rel = (f) => '/' + path.relative(DIST, f).split(path.sep).join('/')
const html = files.filter((f) => f.endsWith('.html'))
const newPages = html.filter((f) => /^\/(rutas|paradas|como-llegar|negocios\/index|privacy|terminos)/.test(rel(f)) || ['/404.html', '/index.html'].includes(rel(f)))

// 1. Cada URL del sitemap existe en dist/.
const pagesXml = await readFile(path.join(DIST, 'sitemap-paginas.xml'), 'utf8')
const locs = [...pagesXml.matchAll(/<loc>https:\/\/www\.yuubus\.com([^<]*)<\/loc>/g)].map((m) => m[1])
for (const loc of locs) {
  if (loc.startsWith('/eventos/')) continue // la sirve el Worker en vivo
  const target = loc.endsWith('/') ? path.join(DIST, loc, 'index.html') : path.join(DIST, loc)
  check(await stat(target).then(() => true, () => false), `Sitemap apunta a una página inexistente: ${loc}`)
}
const index = await readFile(path.join(DIST, 'sitemap.xml'), 'utf8')
check(index.includes('/sitemap-paginas.xml') && index.includes('/sitemap-eventos.xml'), 'El índice de sitemaps no enlaza páginas y eventos')

// 2. Rutas: una página por ruta del catálogo, títulos únicos, sin mapa en la carga inicial.
const stats = JSON.parse(await readFile(path.join(DIST, 'route-stats.json'), 'utf8'))
const routePages = html.filter((f) => /^\/rutas\/[a-z]{2}\d{2}[a-z0-9-]*\/index\.html$/.test(rel(f)))
check(routePages.length === stats.routes, `Hay ${routePages.length} páginas de ruta y ${stats.routes} rutas en el catálogo`)
const titles = new Map()
let heaviest = { size: 0, page: '' }
for (const file of routePages) {
  const text = await readFile(file, 'utf8')
  const title = text.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''
  check(/^Ruta [A-Z]+-\d+/.test(title), `Título sin código de ruta: ${rel(file)}`)
  check(!titles.has(title), `Título repetido: ${title}`)
  titles.set(title, file)
  check(text.includes(`<link rel="canonical" href="https://www.yuubus.com${rel(file).replace('index.html', '')}">`), `Canonical incorrecto: ${rel(file)}`)
  check(!/maplibre/i.test(text), `La página carga MapLibre de inicio: ${rel(file)}`)
  check(text.includes('data-route-map-open'), `Falta el botón de mapa: ${rel(file)}`)
  check(/<ol class="paradas">/.test(text), `Sin lista de paradas en el HTML: ${rel(file)}`)
  check(/Actualizada/.test(text), `Sin fecha de actualización: ${rel(file)}`)
  check(/Ida <small>/.test(text), `Sin sentidos de circulación: ${rel(file)}`)
  if (text.length > heaviest.size) heaviest = { size: text.length, page: rel(file) }
}
check(heaviest.size < 120_000, `Página de ruta demasiado pesada: ${heaviest.page} (${heaviest.size} bytes)`)

// 3. Páginas nuevas: sin notas internas, sin scripts en línea, marca correcta.
for (const file of newPages) {
  const text = await readFile(file, 'utf8')
  check(!/REQUIERE (REVISIÓN|DEFINICIÓN)/i.test(text), `Nota interna publicada en ${rel(file)}`)
  check(!/<script(?![^>]*(type="application\/(ld\+)?json"|src=))[^>]*>/.test(text), `Script en línea en ${rel(file)}`)
  check(!/>Yuu Bus</.test(text), `Marca «Yuu Bus» en ${rel(file)}`)
  check(!/rubengioreyes@/.test(text), `Correo antiguo en ${rel(file)}`)
}

// 3b. Enlaces internos: todo href="/..." de las páginas nuevas existe en dist/ o lo sirve el Worker.
const redirects = await readFile(path.join(DIST, '_redirects'), 'utf8')
const exists = async (href) => {
  const clean = href.split(/[?#]/)[0]
  if (/^\/eventos\//.test(clean) || clean === '/events-preview.json') return true
  const target = clean.endsWith('/') ? path.join(DIST, clean, 'index.html') : path.join(DIST, clean)
  return stat(target).then(() => true, () => false)
}
let links = 0
for (const file of newPages) {
  const text = await readFile(file, 'utf8')
  for (const [, href] of text.matchAll(/href="(\/[^"]*)"/g)) {
    links++
    check(await exists(href), `Enlace roto ${href} en ${rel(file)}`)
  }
}

// 3c. Cada URL de ruta anterior redirige con 301 a una página que existe.
const legacy = [...redirects.matchAll(/^\/rutas\/([a-z]+-\d+)\/ (\/rutas\/[^ ]+) 301$/gm)]
check(legacy.length === stats.routes, `Redirecciones de rutas: ${legacy.length} de ${stats.routes}`)
for (const [, , target] of legacy) check(await exists(target), `Redirección a página inexistente: ${target}`)

// 3d. Paradas y lugares: páginas con contenido real, ninguna vacía.
const hubPages = html.filter((f) => /^\/paradas\/[^/]+\/index\.html$/.test(rel(f)))
const placePages = html.filter((f) => /^\/como-llegar\/[^/]+\/index\.html$/.test(rel(f)))
for (const file of [...hubPages, ...placePages]) {
  const text = await readFile(file, 'utf8')
  check((text.match(/href="\/rutas\//g) ?? []).length >= 1, `Página sin rutas enlazadas: ${rel(file)}`)
}

// 4. 404 real y sin páginas comodín.
const notFound = await readFile(path.join(DIST, '404.html'), 'utf8')
check(notFound.includes('noindex'), 'La página 404 debe llevar noindex')

// 5. Sin mapas de origen publicados.
check(!files.some((f) => f.endsWith('.map')), 'Hay source maps en dist/')

const mapChunk = files.find((f) => /maplibre-gl\.[^/]+\.js$/.test(f))
console.log(`Páginas HTML: ${html.length} · rutas: ${routePages.length} · paradas: ${hubPages.length} · lugares: ${placePages.length} · URLs en sitemap: ${locs.length} · enlaces internos revisados: ${links}`)
console.log(`Página de ruta más pesada: ${heaviest.page} (${Math.round(heaviest.size / 1024)} KB sin comprimir)`)
if (mapChunk) console.log(`Motor de mapa (solo al tocar): ${Math.round((await stat(mapChunk)).size / 1024)} KB sin comprimir`)
if (problems.length) {
  console.error(`\n${problems.length} problema(s):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('Revisión del build: correcta.')
