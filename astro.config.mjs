// @ts-check
import { defineConfig } from 'astro/config'

// Sitio 100 % estático: Cloudflare sirve dist/ y un Worker pequeño atiende eventos.
export default defineConfig({
  site: 'https://www.yuubus.com',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  // Los mapas de origen no se publican.
  vite: { build: { sourcemap: false } },
})
