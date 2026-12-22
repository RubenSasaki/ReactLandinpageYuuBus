// Páginas de eventos con el Sistema C. Cabecera, pie y metadatos vienen de
// src/lib/chrome.mjs, los mismos que usan las páginas estáticas de Astro.
import { ORIGIN, formatDate, formatTime, schemaEvent, escapeHtml as h } from './event-contract.mjs'
import { indexacion } from './event-policy.mjs'
import { page, breadcrumbs, PLAY_URL } from '../src/lib/chrome.mjs'
import { detailPiloto, vigencia } from './event-piloto.mjs'

const INDEX = 'index, follow, max-image-preview:large'
const NOINDEX = 'noindex, follow'
const fecha = (iso) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'long' }).format(new Date(iso))
const SCRIPT = '<script type="module" src="/js/evento.js"></script>'
const claseEstado = (estado) => `estado estado--${estado.toLowerCase().replace(/\s+/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`

function cartel(e, prioridad = false) {
  return e.image
    ? `<img src="${h(e.image)}" alt="${h(e.imageAlt)}" width="720" height="960" ${prioridad ? 'fetchpriority="high"' : 'loading="lazy"'} referrerpolicy="no-referrer">`
    : `<div class="evento-sin-imagen"><small>AGENDA YUUBUS</small><strong>${h(e.title)}</strong><small>Imagen no disponible</small></div>`
}

export function tarjeta(e, guia, now = new Date()) {
  // Piloto: la tarjeta muestra la vigencia («Hasta el 6 de enero») en lugar de la fecha de inicio.
  const cuando = guia?.piloto?.[e.id] ? vigencia(e, now).destacado : formatDate(e)
  return `<article class="tarjeta tarjeta--evento">${cartel(e)}<div><p class="etiqueta">${h(e.category)} · ${h(cuando)}</p><h3>${h(e.title)}</h3><p>${h(e.venue)}</p></div><a class="cubre" href="/eventos/${h(e.slug)}/"><span class="sr-only">Ver ${h(e.title)}</span></a></article>`
}

export function detail(e, routes, now = new Date(), extra = '', guia = null) {
  if (guia?.piloto?.[e.id]) return detailPiloto(e, guia.piloto[e.id], guia, now, extra)
  const { estado, indexar } = indexacion(e, now)
  const terminado = estado === 'Finalizado'
  const url = `${ORIGIN}/eventos/${e.slug}/`
  const appHref = `yuubus://event/${encodeURIComponent(e.id)}`
  const confirmadas = e.routes.map((id) => routes.find((r) => r.id === id)).filter(Boolean)
  const acceso = e.free !== null ? (e.free ? 'Entrada gratuita' : e.price !== null ? `$${e.price.toLocaleString('es-MX')} MXN` : 'Consulta al organizador') : null
  const datos = [
    ['Fecha', formatDate(e)],
    e.start ? ['Inicio (hora de Oaxaca)', `${formatTime(e.start)} h`] : null,
    ['Lugar', `${e.venue}${e.municipality ? ` · ${e.municipality}` : ''}`],
    acceso ? ['Acceso', acceso] : null,
    e.audience ? ['Audiencia', e.audience] : null,
    e.adultOnly === true ? ['Restricción', 'Solo mayores de edad'] : null,
  ].filter(Boolean).map(([t, d]) => `<div><dt>${h(t)}</dt><dd>${h(d)}</dd></div>`).join('')
  const avisoFin = terminado
    ? `<p class="bloque aviso-finalizado" role="note"><strong>Este evento ya terminó${e.end ? ` (${h(fecha(e.end))})` : ''}.</strong> La información se conserva como referencia. <a href="/eventos/">Consulta la agenda vigente</a>.</p>`
    : ''
  const rutas = confirmadas.length
    ? `<h3>Rutas registradas cerca del recinto</h3><div class="chips">${confirmadas.map((r) => `<a class="chip-ruta" style="--ruta:${h(r.color)}" href="/rutas/${h(r.slug)}/">${h(r.code ?? String(r.id).replace(/^([A-Z]+)(\d+)$/, '$1-$2'))}</a>`).join('')}</div><p class="aviso">Proximidad según el catálogo. No garantiza servicio a la hora del evento ni un viaje directo desde tu origen.</p>`
    : '<p><a href="/rutas/">Consultar el catálogo de rutas</a></p>'
  const ubicacion = e.coordinates
    ? `<p><a href="https://www.openstreetmap.org/?mlat=${e.coordinates.lat}&amp;mlon=${e.coordinates.lng}#map=17/${e.coordinates.lat}/${e.coordinates.lng}" target="_blank" rel="noopener noreferrer">Ver ubicación en el mapa ↗</a></p>`
    : '<p>La ubicación exacta está por confirmar. Consulta al organizador antes de planear tu viaje.</p>'
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${e.title} · ${formatDate(e)}. Consulta el evento y cómo llegar con YuuBus: ${url}`)}`
  const body = `<main id="contenido" class="contenedor"><nav class="migas" aria-label="Ruta de navegación"><a href="/">Inicio</a><span>/</span><a href="/eventos/">Eventos</a><span>/</span><span aria-current="page">${h(e.title)}</span></nav>${avisoFin}<div class="evento"><figure class="evento-cartel">${cartel(e, true)}</figure><div class="detalle-cabeza"><div class="chips"><span class="chip">${h(e.category)}</span><span class="${claseEstado(estado)}">${estado}</span></div><h1>${h(e.title)}</h1><p class="intro">${h(e.description)}</p><dl class="datos">${datos}</dl>${terminado ? '' : `<div class="compartir"><a class="boton boton--primario" href="#como-llegar">Ver cómo llegar ↓</a><a class="boton boton--secundario" href="${appHref}">Abrir en YuuBus</a></div><p class="aviso">¿Aún no tienes la app? <a href="${PLAY_URL}" target="_blank" rel="noopener noreferrer">Descárgala para Android</a>.</p>`}</div></div><section class="bloque" id="como-llegar" aria-labelledby="t-llegar"><h2 id="t-llegar">Cómo llegar a ${h(e.venue)}</h2>${e.address ? `<p>${h(e.address)}</p>` : ''}${ubicacion}${rutas}${terminado ? '' : '<p>En la app, abre el evento y toca <strong>Cómo llegar</strong> para elegir tu origen y comparar opciones. Confirma horarios y servicio antes de salir.</p>'}</section>${extra}<section class="bloque compartir" aria-label="Compartir evento"><div><h2>Comparte el plan</h2><p>El evento y cómo llegar, en un mismo enlace.</p></div><button class="boton boton--secundario" type="button" data-compartir data-url="${url}" data-titulo="${h(e.title)}">Compartir enlace</button><a class="boton boton--secundario" href="${whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a><p role="status" data-compartir-estado></p></section><p class="aviso">${e.source ? `<a href="${h(e.source)}" target="_blank" rel="noopener noreferrer">Fuente del evento ↗</a>. ` : ''}Información de la agenda de YuuBus${e.end ? ` (cierre registrado: ${h(new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(e.end)))})` : ''}. Los datos pueden cambiar; confirma con el organizador.</p></main>`
  const imagen = e.image ? { url: e.image, alt: e.imageAlt } : undefined
  return page({
    section: 'eventos',
    title: `${e.title} en Oaxaca · ${formatDate(e)} | YuuBus`,
    description: `${terminado ? 'Evento finalizado. ' : ''}${e.title} en ${e.venue}. ${formatDate(e)}. Consulta el evento, su ubicación y rutas cercanas con YuuBus.`,
    canonical: url,
    robots: indexar ? INDEX : NOINDEX,
    og: imagen,
    type: 'article',
    structuredData: [breadcrumbs([['Inicio', '/'], ['Eventos', '/eventos/'], [e.title, `/eventos/${e.slug}/`]]), schemaEvent(e)],
    body,
    scripts: SCRIPT,
  })
}

export function listing(vigentes, historicos = [], guia = null, now = new Date()) {
  const cards = vigentes.map((e) => tarjeta(e, guia, now)).join('')
  const pasados = historicos.length
    ? `<section class="seccion seccion--ajustada" aria-labelledby="t-pasados"><h2 id="t-pasados">Eventos recientes que ya terminaron</h2><div class="rejilla">${historicos.map((e) => tarjeta(e, guia, now)).join('')}</div></section>`
    : ''
  return page({
    section: 'eventos',
    title: 'Eventos en Oaxaca y cómo llegar | YuuBus',
    description: 'Descubre eventos publicados en Oaxaca, ubica el recinto y consulta las rutas para llegar con YuuBus.',
    canonical: `${ORIGIN}/eventos/`,
    robots: vigentes.length ? INDEX : NOINDEX,
    structuredData: [breadcrumbs([['Inicio', '/'], ['Eventos', '/eventos/']]), ...(vigentes.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: vigentes.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}/eventos/${e.slug}/`, name: e.title })) }] : [])],
    body: `<main id="contenido" class="contenedor"><header class="detalle-cabeza"><p class="etiqueta">Oaxaca se vive en movimiento</p><h1>Encuentra un plan. Descubre cómo llegar.</h1><p class="intro">Conciertos, cultura y encuentros. Consulta la agenda y conecta tu próximo destino con una ruta.</p></header><section class="seccion seccion--ajustada" aria-label="Eventos publicados"><div class="rejilla">${cards || '<p>No hay eventos próximos publicados. Vuelve pronto o consulta las <a href="/rutas/">rutas de Oaxaca</a>.</p>'}</div></section>${pasados}</main>`,
  })
}

export function missing() {
  return page({ section: 'eventos', title: 'Evento no disponible | YuuBus', description: 'Este evento no está disponible en la agenda pública.', canonical: `${ORIGIN}/eventos/`, robots: NOINDEX,
    body: '<main id="contenido" class="contenedor detalle-cabeza"><p class="etiqueta">Agenda YuuBus</p><h1>Este evento no está disponible.</h1><p class="intro">Puede haber terminado, cambiado de enlace o dejado de publicarse.</p><p><a class="boton boton--primario" href="/eventos/">Ver la agenda de eventos</a></p></main>' })
}

export function unavailable() {
  return page({ section: 'eventos', title: 'Agenda temporalmente no disponible | YuuBus', description: 'No pudimos actualizar la agenda. Intenta nuevamente en unos minutos.', canonical: `${ORIGIN}/eventos/`, robots: NOINDEX,
    body: '<main id="contenido" class="contenedor detalle-cabeza"><h1>No pudimos cargar la agenda.</h1><p class="intro">Intenta nuevamente en unos minutos.</p><p><a class="boton boton--secundario" href="/">Volver al inicio</a></p></main>' })
}
