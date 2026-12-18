// Utilidades de sitemap compartidas por el build y el Worker de eventos.
import { SITE_ORIGIN, escapeHtml } from './chrome.mjs'

export function urlset(entries) {
  const nodes = entries.map(({ path, lastmod }) =>
    `  <url><loc>${escapeHtml(new URL(path, SITE_ORIGIN).href)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${nodes.join('\n')}\n</urlset>\n`
}

export function sitemapIndex(paths) {
  const nodes = paths.map((path) => `  <sitemap><loc>${new URL(path, SITE_ORIGIN).href}</loc></sitemap>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${nodes.join('\n')}\n</sitemapindex>\n`
}

// Fecha del feed si es válida; si no, se omite antes que inventar una.
export function feedDate(value) {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}
