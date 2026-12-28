import { getSiteData } from '../lib/site-data.mjs'
import { getNegocios, MIN_INDEXABLE } from '../lib/negocios.mjs'
import { urlset, feedDate } from '../lib/sitemap.mjs'

export async function GET() {
  const { routes, hubs, places, generatedAt } = await getSiteData()
  const feed = feedDate(generatedAt)
  const newest = routes.map((r) => r.updated).filter(Boolean).sort().at(-1) ?? feed
  const entries = [
    { path: '/', lastmod: newest },
    { path: '/rutas/', lastmod: newest },
    { path: '/planea/', lastmod: '2026-12-28' },
    { path: '/tarifas/', lastmod: '2026-12-28' },
    ...routes.map((r) => ({ path: `/rutas/${r.slug}/`, lastmod: r.updated ?? feed })),
    { path: '/paradas/', lastmod: newest },
    ...hubs.map((h) => ({ path: `/paradas/${h.slug}/`, lastmod: newest })),
    { path: '/como-llegar/', lastmod: newest },
    ...places.filter((p) => p.conectado).map((p) => ({ path: `/como-llegar/${p.slug}/`, lastmod: newest })),
    ...(getNegocios().total >= MIN_INDEXABLE ? [{ path: '/negocios/' }] : []),
    { path: '/anunciate/' },
    { path: '/colabora/' },
    { path: '/privacy/' },
    { path: '/terminos/' },
  ]
  return new Response(urlset(entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
