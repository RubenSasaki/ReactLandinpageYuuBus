export const GET = () => new Response('User-agent: *\nAllow: /\n\nSitemap: https://www.yuubus.com/sitemap.xml\n', {
  headers: { 'Content-Type': 'text/plain; charset=utf-8' },
})
