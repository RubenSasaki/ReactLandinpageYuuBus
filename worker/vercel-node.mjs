// Adaptador para Vercel (función Node, mismo formato que usa hoy la producción):
// traduce la petición de Node a Request y ejecuta el mismo handleEvents del Worker de Cloudflare.
// Los índices estáticos (rutas y paradas) se leen del disco de la función, sin salir a la red.
import { readFile } from 'node:fs/promises'
import { handleEvents, isEventPath } from './index.mjs'

const ORIGIN = 'https://www.yuubus.com'
const here = (file) => new URL(file, import.meta.url)

const assets = {
  async fetch(url) {
    const name = new URL(url).pathname
    if (!['/routes-index.json', '/paradas-index.json', '/eventos-guia.json'].includes(name)) return new Response('', { status: 404 })
    return new Response(await readFile(here(`.${name}`)), { headers: { 'Content-Type': 'application/json' } })
  },
}

export default async function handler(req, res) {
  const incoming = new URL(req.url, ORIGIN)
  // La ruta original llega en ?path= (ver la regla de config.json).
  const path = '/' + (incoming.searchParams.get('path') ?? incoming.pathname).replace(/^\/+/, '')
  if (!isEventPath(path)) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found') }
  const request = new Request(ORIGIN + path, { method: req.method, headers: { accept: req.headers.accept ?? '*/*' } })
  const env = {
    EVENTS_SUPABASE_URL: process.env.EVENTS_SUPABASE_URL || process.env.SUPABASE_URL,
    EVENTS_SUPABASE_PUBLISHABLE_KEY: process.env.EVENTS_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY,
    ASSETS: assets,
  }
  const response = await handleEvents(request, env)
  res.statusCode = response.status
  response.headers.forEach((value, key) => res.setHeader(key, value))
  res.end(req.method === 'HEAD' ? '' : Buffer.from(await response.arrayBuffer()))
}
