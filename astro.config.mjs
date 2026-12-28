// @ts-check
import { defineConfig } from 'astro/config'
import { writeFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Redirecciones 301 de las URLs de ruta anteriores (/rutas/ra-07/) a las nuevas
// (/rutas/ra07-uxacha/). Se generan desde el catálogo al terminar el build.
function legacyRouteRedirects() {
  return {
    name: 'yuubus-legacy-route-redirects',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const { getCatalog } = await import('./src/lib/catalog.mjs')
        const { routes } = await getCatalog()
        const file = fileURLToPath(new URL('_redirects', dir))
        const base = await readFile(file, 'utf8').catch(() => '')
        const lines = routes.filter((r) => r.legacySlug !== r.slug).flatMap((r) => [
          `/rutas/${r.legacySlug} /rutas/${r.slug}/ 301`,
          `/rutas/${r.legacySlug}/ /rutas/${r.slug}/ 301`,
        ])
        // Nombres anteriores (RC14 «Laba' Yuroo») y rutas dadas de baja (RT05).
        const anteriores = JSON.parse(await readFile(new URL('./src/data/rutas-anteriores.json', import.meta.url), 'utf8'))
        const vigentes = new Set(routes.map((r) => r.slug))
        for (const [viejo, id] of Object.entries(anteriores)) {
          if (viejo.startsWith('_') || vigentes.has(viejo)) continue
          const destino = routes.find((r) => r.id === id)
          const a = destino ? `/rutas/${destino.slug}/` : '/rutas/'
          lines.push(`/rutas/${viejo} ${a} 301`, `/rutas/${viejo}/ ${a} 301`)
        }
        await writeFile(file, `${base.trimEnd()}\n\n# URLs anteriores de rutas (generado en el build)\n${lines.join('\n')}\n`)
      },
    },
  }
}

// Sitio 100 % estático: Cloudflare sirve dist/ y un Worker pequeño atiende eventos.
export default defineConfig({
  site: 'https://www.yuubus.com',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  integrations: [legacyRouteRedirects()],
  vite: { build: { sourcemap: false, chunkSizeWarningLimit: 1200 } },
})
