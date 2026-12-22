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
const newPages = html.filter((f) => /^\/(rutas|paradas|como-llegar|negocios\/index|privacy|terminos|anunciate|colabora)/.test(rel(f)) || ['/404.html', '/index.html'].includes(rel(f)))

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
let sinParada = 0
for (const file of [...hubPages, ...placePages]) {
  const text = await readFile(file, 'utf8')
  const noindex = /<meta name="robots" content="noindex/.test(text)
  if (noindex && /Sin ruta registrada/.test(text)) { sinParada++; continue } // ficha informativa, sin conexiones inventadas
  check((text.match(/href="\/rutas\//g) ?? []).length >= 1, `Página sin rutas enlazadas: ${rel(file)}`)
}

// 3e. Metadatos sociales, datos estructurados y canónicas en todas las páginas nuevas;
// el sitemap contiene exactamente las páginas indexables.
const indexables = new Set()
const ogImages = new Set()
for (const file of newPages) {
  if (rel(file) === '/404.html') continue
  const text = await readFile(file, 'utf8')
  const url = rel(file).replace(/index\.html$/, '')
  const meta = (attr, name) => text.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1]
  const canonical = text.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  check(canonical === `https://www.yuubus.com${url}`, `Canónica incorrecta en ${url}: ${canonical}`)
  check(meta('property', 'og:url') === canonical, `og:url distinta de la canónica en ${url}`)
  for (const [attr, name] of [['property', 'og:title'], ['property', 'og:description'], ['property', 'og:image'], ['property', 'og:image:alt'], ['name', 'twitter:card'], ['name', 'twitter:image'], ['name', 'description']]) {
    check(meta(attr, name), `Falta ${name} en ${url}`)
  }
  const image = meta('property', 'og:image') ?? ''
  if (image.startsWith('https://www.yuubus.com/')) ogImages.add(image.slice('https://www.yuubus.com'.length))
  const blocks = [...text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1])
  check(blocks.length > 0, `Sin datos estructurados en ${url}`)
  for (const b of blocks) { try { JSON.parse(b) } catch { problems.push(`JSON-LD inválido en ${url}`) } }
  if (url !== '/') check(blocks.some((b) => b.includes('"BreadcrumbList"')), `Sin BreadcrumbList en ${url}`)
  if (!/<meta name="robots" content="noindex/.test(text)) indexables.add(url)
}
for (const img of ogImages) check(await exists(img), `Imagen para compartir inexistente: ${img}`)
const enSitemap = new Set(locs)
for (const url of indexables) check(enSitemap.has(url), `Página indexable fuera del sitemap: ${url}`)
for (const url of locs) if (!url.startsWith('/eventos/')) check(indexables.has(url), `URL en el sitemap que no es indexable: ${url}`)

// 4. 404 real y sin páginas comodín.
const notFound = await readFile(path.join(DIST, '404.html'), 'utf8')
check(notFound.includes('noindex'), 'La página 404 debe llevar noindex')

// 4c. Piloto de eventos: cada parada indicada existe y tiene ancla en su página de ruta.
{
  const guia = JSON.parse(await readFile(path.join(DIST, 'eventos-guia.json'), 'utf8'))
  for (const [id, p] of Object.entries(guia.piloto)) {
    for (const parada of p.paradas) {
      const ruta = guia.rutas.find((r) => r.paradas.some(([pid]) => pid === parada.id))
      check(ruta, `Piloto ${id}: parada ${parada.id} fuera del catálogo`)
      if (ruta) check((await readFile(path.join(DIST, 'rutas', ruta.slug, 'index.html'), 'utf8')).includes(`id="${parada.id}"`), `Sin ancla ${parada.id} en /rutas/${ruta.slug}/`)
    }
  }
}

// 4b. Nunca se publican muestras de revisión local.
check(!files.some((f) => /\/_muestra\//.test(f)), 'Hay páginas de muestra en dist/')

// 5. Sin mapas de origen publicados.
check(!files.some((f) => f.endsWith('.map')), 'Hay source maps en dist/')

const mapChunk = files.find((f) => /maplibre-gl\.[^/]+\.js$/.test(f))
console.log(`Páginas HTML: ${html.length} · rutas: ${routePages.length} · paradas: ${hubPages.length} · lugares: ${placePages.length} (${sinParada} sin parada, noindex) · imágenes para compartir: ${ogImages.size} · URLs en sitemap: ${locs.length} · enlaces internos revisados: ${links}`)
console.log(`Página de ruta más pesada: ${heaviest.page} (${Math.round(heaviest.size / 1024)} KB sin comprimir)`)
if (mapChunk) console.log(`Motor de mapa (solo al tocar): ${Math.round((await stat(mapChunk)).size / 1024)} KB sin comprimir`)
if (problems.length) {
  console.error(`\n${problems.length} problema(s):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('Revisión del build: correcta.')
