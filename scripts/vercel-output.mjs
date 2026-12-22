// Salida para Vercel (Build Output API v3), solo cuando el build corre en Vercel (VERCEL=1)
// o con --forzar. Mismo método que la producción anterior (scripts/build-catalog.mjs):
// - static/: el sitio de dist/
// - functions/api/eventos.func: la agenda (worker/vercel-node.mjs, empaquetado con esbuild)
// - config.json: www, barra final, redirecciones de _redirects, cabeceras de _headers, eventos y 404.
import { cp, mkdir, readFile, rm, writeFile, copyFile } from 'node:fs/promises'
import { build } from 'esbuild'

if (!process.env.VERCEL && !process.argv.includes('--forzar')) process.exit(0)

const OUT = '.vercel/output'
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
await rm(OUT, { recursive: true, force: true })
await mkdir(`${OUT}/static`, { recursive: true })
await cp('dist', `${OUT}/static`, { recursive: true, filter: (src) => !/\/(_headers|_redirects|\.prerender)(\/|$)/.test(src) })

const fn = `${OUT}/functions/api/eventos.func`
await mkdir(fn, { recursive: true })
await build({ entryPoints: ['worker/vercel-node.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: `${fn}/index.mjs`, logLevel: 'warning' })
await copyFile('dist/routes-index.json', `${fn}/routes-index.json`)
await copyFile('dist/paradas-index.json', `${fn}/paradas-index.json`)
await copyFile('dist/eventos-guia.json', `${fn}/eventos-guia.json`)
await writeFile(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 30 }))

// Cabeceras: formato de Cloudflare (_headers) traducido a rutas de Vercel.
const headerRoutes = []
let current
for (const line of (await readFile('dist/_headers', 'utf8')).split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue
  if (!/^\s/.test(line)) { current = { src: '^' + escape(line.trim()).replace(/\\\*/g, '.*') + '$', headers: {}, continue: true }; headerRoutes.push(current); continue }
  const i = line.indexOf(':')
  current.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim()
}

// Redirecciones: mismas de _redirects (rutas anteriores y alias legales), con o sin barra final.
const redirectRoutes = (await readFile('dist/_redirects', 'utf8')).split('\n')
  .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/))
  .map(([from, to, status]) => ({ src: '^' + escape(from.replace(/\/$/, '')) + '/?$', status: Number(status) || 301, headers: { Location: to } }))
const unique = [...new Map(redirectRoutes.map((r) => [r.src, r])).values()]

const config = {
  version: 3,
  routes: [
    { src: '^/(.*)$', has: [{ type: 'host', value: 'yuubus.com' }], status: 308, headers: { Location: 'https://www.yuubus.com/$1' } },
    ...headerRoutes,
    { src: '^/negocios/rancho-mijangos-preview(?:/.*)?$', headers: { 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
    ...unique,
    { src: '^/(eventos(?:/.*)?|events-preview\\.json|eventos-cerca\\.json|sitemap-eventos\\.xml)$', dest: '/api/eventos?path=$1' },
    // Barra final en páginas (como Cloudflare force-trailing-slash); no toca archivos ni /api.
    { src: '^/(?!api/)((?:[^/]+/)*[^/.]+)$', status: 308, headers: { Location: '/$1/' } },
    { handle: 'filesystem' },
    { src: '^/(.*)$', status: 404, dest: '/404.html' },
  ],
}
await writeFile(`${OUT}/config.json`, JSON.stringify(config, null, 2) + '\n')
console.log(`Vercel: ${unique.length} redirecciones, ${headerRoutes.length} reglas de cabeceras, función de eventos empaquetada.`)
