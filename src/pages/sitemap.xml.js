import { sitemapIndex } from '../lib/sitemap.mjs'
// Índice: páginas generadas en el build + eventos que sirve el Worker en vivo.
export const GET = () => new Response(sitemapIndex(['/sitemap-paginas.xml', '/sitemap-eventos.xml']), {
  headers: { 'Content-Type': 'application/xml; charset=utf-8' },
})
