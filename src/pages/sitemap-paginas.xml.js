import { getCatalog } from '../lib/catalog.mjs'
import { urlset, feedDate } from '../lib/sitemap.mjs'

export async function GET() {
  const { routes, generatedAt } = await getCatalog()
  const lastmod = feedDate(generatedAt)
  const entries = [
    { path: '/' },
    { path: '/rutas/', lastmod },
    ...routes.map((route) => ({ path: `/rutas/${route.slug}/`, lastmod })),
    { path: '/eventos/' },
    { path: '/anunciate/' },
    { path: '/colabora/' },
    { path: '/privacy/' },
    { path: '/terminos/' },
  ]
  return new Response(urlset(entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
