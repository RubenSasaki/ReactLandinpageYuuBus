// Cabecera y pie compartidos por las páginas de Astro y por el Worker de eventos.
// Una sola fuente para que las páginas estáticas y las dinámicas no se separen.

export const SITE_ORIGIN = 'https://www.yuubus.com'
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=mx.oaxaca.rutasoaxaca'
export const SUPPORT_EMAIL = 'montealbancode@gmail.com'

export function escapeHtml(value) {
  return String(value)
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

export function staticHeader() {
  return `<a class="skip-link" href="#contenido">Saltar al contenido</a><header class="page-header"><div class="page-header-inner"><a class="page-brand" href="/" aria-label="YuuBus — inicio"><img src="/yuubus-icon-192.png" alt="" width="38" height="38"><span>YuuBus</span></a><nav class="route-page-nav" aria-label="Navegación"><a class="route-page-primary" href="/rutas/">Rutas</a><a class="route-page-primary" href="/anunciate/">Anúnciate</a><details class="nav-more"><summary>Más</summary><nav class="nav-more-menu" aria-label="Navegación secundaria"><a class="nav-more-mobile-primary" href="/rutas/">Rutas</a><a class="nav-more-mobile-primary" href="/anunciate/">Anúnciate</a><a href="/eventos/">Eventos</a><a href="/colabora/">Colabora</a><a href="/privacy/">Aviso de privacidad</a><a href="/terminos/">Términos y condiciones</a></nav></details><a href="/">Inicio</a></nav></div></header>`
}

export function staticFooter() {
  return `<footer><div class="footer-greca" aria-hidden="true"></div><img class="footer-logo" src="/yuubus-icon-192.png" alt="Icono de YuuBus" width="192" height="192" loading="lazy"><strong class="footer-brand">YuuBus</strong><span class="footer-studio">Un producto de MonteCode</span><strong class="footer-trust">Muévete y descubre Oaxaca.</strong><nav class="footer-links" aria-label="Enlaces del pie de página"><a href="/rutas/">Rutas</a><a href="/anunciate/">Anúnciate</a><a href="/eventos/">Eventos</a><a href="/colabora/">Colabora</a><a href="/privacy/">Aviso de privacidad</a><a href="/terminos/">Términos y condiciones</a></nav><p>Hecha en Oaxaca de Juárez, México.<br>App comunitaria, no oficial: no representa a BinniBus ni a ninguna autoridad de transporte.<br>Contacto: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p></footer>`
}
