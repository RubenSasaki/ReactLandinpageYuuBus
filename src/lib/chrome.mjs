// Cabecera, pie y metadatos del Sistema C, compartidos por las páginas de Astro
// y por el Worker de eventos. Una sola fuente para que estáticas y dinámicas no se separen.

export const SITE_ORIGIN = 'https://www.yuubus.com'
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=mx.oaxaca.rutasoaxaca'
// Sin enlace público de App Store todavía: no se muestra ningún botón de iOS hasta que exista.
export const APP_STORE_URL = ''
export const SUPPORT_EMAIL = 'montealbancode@gmail.com'
export const DEFAULT_OG = { url: `${SITE_ORIGIN}/og-yuubus.png`, width: 1200, height: 630, alt: 'YuuBus: muévete y descubre Oaxaca' }

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

// JSON dentro de <script type="application/ld+json">: nunca debe cerrar la etiqueta.
export function jsonLd(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}

export const NAV = [
  { href: '/planea/', label: 'Planea', key: 'planea' },
  { href: '/rutas/', label: 'Rutas', key: 'rutas' },
  { href: '/paradas/', label: 'Paradas', key: 'paradas' },
  { href: '/tarifas/', label: 'Tarifas', key: 'tarifas' },
  { href: '/como-llegar/', label: 'Cómo llegar', key: 'lugares' },
  { href: '/eventos/', label: 'Eventos', key: 'eventos' },
  { href: '/negocios/', label: 'Negocios', key: 'negocios' },
]

const h = escapeHtml

// Metadatos de la cabeza del documento. og:url siempre igual a la canónica.
export function headMeta({ title, description, canonical, robots = 'index, follow, max-image-preview:large', og, type = 'website', structuredData }) {
  // Imagen propia sin medidas conocidas: no se declaran medidas.
  const image = og ?? DEFAULT_OG
  const ld = structuredData ? `<script type="application/ld+json">${jsonLd(structuredData)}</script>` : ''
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(title)}</title><meta name="description" content="${h(description)}"><meta name="robots" content="${h(robots)}"><link rel="canonical" href="${h(canonical)}"><meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(description)}"><meta property="og:type" content="${h(type)}"><meta property="og:url" content="${h(canonical)}"><meta property="og:site_name" content="YuuBus"><meta property="og:locale" content="es_MX"><meta property="og:image" content="${h(image.url)}"><meta property="og:image:alt" content="${h(image.alt)}">${image.width ? `<meta property="og:image:width" content="${image.width}"><meta property="og:image:height" content="${image.height}">` : ''}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${h(title)}"><meta name="twitter:description" content="${h(description)}"><meta name="twitter:image" content="${h(image.url)}"><meta name="twitter:image:alt" content="${h(image.alt)}"><meta name="theme-color" content="#2D1B69"><meta name="geo.region" content="MX-OAX"><meta name="geo.placename" content="Oaxaca de Juárez"><link rel="icon" type="image/svg+xml" href="/brand/yuubus-simbolo.svg"><link rel="icon" type="image/png" href="/yuubus-icon-192.png"><link rel="apple-touch-icon" href="/yuubus-icon-192.png"><link rel="preload" href="/assets/production-202609/inter-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/styles/site.css">${ld}`
}

export function siteHeader(section) {
  const links = NAV.map((i) => `<a href="${i.href}"${i.key === section ? ' aria-current="page"' : ''}>${i.label}</a>`).join('')
  const mobile = NAV.map((i) => `<a href="${i.href}">${i.label}</a>`).join('')
  return `<a class="saltar" href="#contenido">Saltar al contenido</a><header class="cabecera"><div class="contenedor"><a class="marca" href="/" aria-label="YuuBus, inicio"><img src="/brand/yuubus-simbolo.svg" alt="" width="38" height="36"><span>YuuBus</span></a><nav class="nav" aria-label="Principal">${links}</nav><a class="boton boton--primario" href="${PLAY_URL}" rel="noopener noreferrer" target="_blank">Descargar</a><details class="menu-movil"><summary aria-label="Abrir menú">Menú</summary><nav aria-label="Principal (móvil)">${mobile}<a href="/anunciate/">Anúnciate</a><a href="/colabora/">Colabora</a></nav></details></div></header>`
}

export function siteFooter(year = new Date().getFullYear()) {
  return `<footer class="pie"><div class="greca" aria-hidden="true"></div><div class="contenedor"><div><strong>YuuBus</strong><p>Muévete y descubre Oaxaca.<br>Un producto de MonteCode.</p><p><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p></div><nav aria-label="Pie de página"><a href="/planea/">Planea tu viaje</a><a href="/rutas/">Rutas</a><a href="/paradas/">Paradas</a><a href="/como-llegar/">Cómo llegar</a><a href="/tarifas/">Tarifas</a><a href="/eventos/">Eventos</a><a href="/negocios/">Negocios</a><a href="/anunciate/">Anúnciate</a><a href="/colabora/">Colabora</a><a href="/privacy/">Aviso de privacidad</a><a href="/terminos/">Términos y condiciones</a><a href="${PLAY_URL}" rel="noopener noreferrer" target="_blank">Google Play</a></nav><small>Información comunitaria, no oficial: YuuBus no representa a BinniBus, a la Secretaría de Movilidad ni a ningún operador. Recorridos y paradas registrados en campo; pueden cambiar sin aviso. © ${year} MonteCode · Oaxaca de Juárez, México.</small></div></footer>`
}

// Documento completo para el Worker (eventos). Mismo HTML que produce Base.astro.
export function page({ section, body, scripts = '', ...meta }) {
  return `<!doctype html><html lang="es-MX"><head>${headMeta(meta)}</head><body>${siteHeader(section)}${body}${siteFooter()}${scripts}</body></html>`
}

export function breadcrumbs(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: new URL(path, SITE_ORIGIN).href })),
  }
}
