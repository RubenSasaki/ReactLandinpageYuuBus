// Plantilla piloto C19 para fichas de evento: título y descripción de búsqueda propios,
// vigencia legible de un vistazo («Hasta el 6 de enero»), y enlaces evento ↔ guía del lugar
// ↔ ruta y parada registrada. Solo se aplica a los eventos de src/data/eventos-piloto.json;
// el resto de la agenda sigue con la plantilla anterior hasta decidir la adopción.
import { ORIGIN, ZONE, schemaEvent, escapeHtml as h } from './event-contract.mjs'
import { indexacion } from './event-policy.mjs'
import { page, breadcrumbs, PLAY_URL } from '../src/lib/chrome.mjs'

export const RADIO_PARADA_M = 500
export const RADIO_LUGAR_M = 300
const INDEX = 'index, follow, max-image-preview:large'
const NOINDEX = 'noindex, follow'

const fmt = (iso, opts) => new Intl.DateTimeFormat('es-MX', { timeZone: ZONE, ...opts }).format(new Date(iso))
// Fechas civiles (AAAA-MM-DD) leídas a mediodía de Oaxaca: sin saltos de día por zona horaria.
const civil = (d) => `${d}T12:00:00-06:00`
const dia = (d) => Number(d.slice(8, 10))
const mes = (d) => fmt(civil(d), { month: 'long' })
const anio = (d) => d.slice(0, 4)
const diaMes = (d) => `${dia(d)} de ${mes(d)}`
const conDia = (d, conAnio = false) => {
  const sem = fmt(civil(d), { weekday: 'long' })
  return `${sem.charAt(0).toUpperCase()}${sem.slice(1)} ${diaMes(d)}${conAnio ? ` de ${anio(d)}` : ''}`
}
// «Del 23 al 27 de diciembre», «Del 30 de noviembre al 6 de enero» (+ años si se piden).
function delAl(ini, fin, conAnio) {
  const mismoAnio = anio(ini) === anio(fin), mismoMes = mismoAnio && ini.slice(5, 7) === fin.slice(5, 7)
  const a = mismoMes ? `${dia(ini)}` : `${diaMes(ini)}${conAnio && !mismoAnio ? ` de ${anio(ini)}` : ''}`
  return `Del ${a} al ${diaMes(fin)}${conAnio ? ` de ${anio(fin)}` : ''}`
}

export function distanceM(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x))
}

// Lo que se lee primero en móvil. En eventos de varios días ya iniciados, la fecha de cierre.
export function vigencia(e, now = new Date()) {
  const { estado } = indexacion(e, now)
  const ini = e.startDate, fin = e.endDate || e.startDate
  const variosDias = fin !== ini
  const hora = e.start ? fmt(e.start, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : null
  const rango = variosDias ? delAl(ini, fin, true) : conDia(ini, true)
  let destacado
  if (estado === 'Finalizado') destacado = `Terminó el ${diaMes(fin)}`
  else if (variosDias && estado === 'En curso') destacado = `Hasta el ${diaMes(fin)}`
  else if (variosDias) destacado = delAl(ini, fin, false)
  else destacado = `${conDia(ini)}${hora ? ` · ${hora} h` : ''}`
  return { estado, destacado, rango, variosDias, hora }
}

const nombreRuta = (r) => `${r.code} ${r.nombre ?? ''}`.trim()

// Paradas registradas de las rutas que indica la ficha. Con identificadores en el piloto se
// usan esos; si no, la más cercana de cada ruta, solo si está a menos de RADIO_PARADA_M.
export function paradasDelEvento(e, guia, override = []) {
  if (!e.coordinates || !guia?.rutas) return []
  const porId = new Map()
  for (const r of guia.rutas) for (const [id, name, lat, lng] of r.paradas) porId.set(id, { ruta: r, id, name, lat, lng })
  let elegidas
  if (override.length) {
    elegidas = override.map((o) => porId.get(o.id) && { ...porId.get(o.id), etiqueta: o.etiqueta }).filter(Boolean)
  } else {
    elegidas = e.routes.map((rid) => guia.rutas.find((r) => r.id === rid)).filter(Boolean).flatMap((r) => {
      const cand = r.paradas.map(([id, name, lat, lng]) => ({ ruta: r, id, name, lat, lng, d: distanceM(e.coordinates, { lat, lng }) }))
        .filter((s) => s.d <= RADIO_PARADA_M).sort((a, b) => a.d - b.d)
      return cand.length ? [cand[0]] : []
    })
  }
  // Una fila por ruta y parada; los dos sentidos se agrupan.
  const filas = new Map()
  for (const s of elegidas) {
    const d = s.d ?? distanceM(e.coordinates, s)
    const key = `${s.ruta.id}|${s.etiqueta ?? s.name}`
    const sentido = /_IDA_/.test(s.id) ? 'ida' : /_REG_/.test(s.id) ? 'regreso' : null
    const prev = filas.get(key)
    if (prev) { prev.sentidos.add(sentido); prev.d = Math.min(prev.d, d); continue }
    filas.set(key, { ruta: s.ruta, id: s.id, nombre: s.etiqueta ?? s.name, d, sentidos: new Set([sentido]) })
  }
  return [...filas.values()].filter((f) => f.d <= RADIO_PARADA_M).sort((a, b) => a.d - b.d).slice(0, 4)
}

export function lugarGuia(e, guia) {
  if (!e.coordinates || !guia?.lugares) return null
  const [l] = guia.lugares.map((p) => ({ ...p, d: distanceM(e.coordinates, p) })).filter((p) => p.d <= RADIO_LUGAR_M).sort((a, b) => a.d - b.d)
  return l ?? null
}

const sentidoTexto = (s) => (s.has('ida') && s.has('regreso') ? 'en ida y regreso' : s.has('ida') ? 'en ida' : s.has('regreso') ? 'en regreso' : '')

export function detailPiloto(e, p, guia, now = new Date(), principales = '') {
  const { estado, destacado, rango } = vigencia(e, now)
  const { indexar } = indexacion(e, now)
  const terminado = estado === 'Finalizado'
  const url = `${ORIGIN}/eventos/${e.slug}/`
  const acceso = e.free !== null ? (e.free ? 'Entrada gratuita' : e.price !== null ? `$${e.price.toLocaleString('es-MX')} MXN` : 'Consulta al organizador') : 'Sin dato de acceso'
  const lugar = lugarGuia(e, guia)
  const paradas = paradasDelEvento(e, guia, p.paradas)
  const parrafos = e.description.split(/\r?\n\s*\r?\n/).map((t) => `<p>${h(t.trim())}</p>`).join('')

  const datos = `<dl class="datos datos--evento">
<div><dt>Cuándo</dt><dd>${h(rango)}${p.horario ? `<span class="dato-nota">${h(p.horario)}</span>` : ''}</dd></div>
<div><dt>Dónde</dt><dd>${h(e.venue)}${e.municipality ? `<span class="dato-nota">${h(e.municipality)}</span>` : ''}</dd></div>
<div><dt>Acceso</dt><dd>${h(acceso)}</dd></div>
</dl>`

  const filas = paradas.map((f) => `<li><a class="chip-ruta" style="--ruta:${h(f.ruta.color ?? '#2D1B69')}" href="/rutas/${h(f.ruta.slug)}/#${h(f.id)}">${h(nombreRuta(f.ruta))}</a><span><strong>${h(f.nombre)}</strong> · parada registrada a ${Math.round(f.d / 10) * 10} m${f.sentidos.size ? `, ${sentidoTexto(f.sentidos)}` : ''}</span></li>`).join('')
  const llegar = `<section class="bloque" id="como-llegar" aria-labelledby="t-llegar"><h2 id="t-llegar">Cómo llegar en camión</h2>
${e.address ? `<p>${h(e.address)}</p>` : ''}
${lugar ? `<p class="enlace-guia"><a href="/como-llegar/${h(lugar.slug)}/">Guía del lugar: ${h(lugar.name)} →</a></p>` : ''}
${paradas.length
    ? `<h3>Rutas con parada registrada cerca</h3><ul class="paradas-evento">${filas}</ul><p class="aviso"><strong>Parada registrada</strong> quiere decir que está en el catálogo de YuuBus. No confirma que la ruta dé servicio ese día ni a esa hora; en días festivos consulta los avisos del transporte antes de salir.</p>`
    : `<p class="aviso"><strong>Sin parada registrada cerca.</strong> YuuBus no tiene paradas registradas a menos de ${RADIO_PARADA_M} m de la sede. No mostramos rutas ni conexiones que no estén registradas en campo.</p>`}
${e.coordinates ? `<p><a href="https://www.openstreetmap.org/?mlat=${e.coordinates.lat}&amp;mlon=${e.coordinates.lng}#map=17/${e.coordinates.lat}/${e.coordinates.lng}" target="_blank" rel="noopener noreferrer">Ver ubicación en el mapa ↗</a></p>` : ''}
</section>`

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${e.title} · ${destacado}. ${url}`)}`
  const body = `<main id="contenido" class="contenedor evento-piloto">
<nav class="migas" aria-label="Ruta de navegación"><a href="/">Inicio</a><span>/</span><a href="/eventos/">Eventos</a><span>/</span><span aria-current="page">${h(e.title)}</span></nav>
${terminado ? `<p class="bloque aviso-finalizado" role="note"><strong>Este evento ya terminó.</strong> La información se conserva como referencia. <a href="/eventos/">Consulta la agenda vigente</a>.</p>` : ''}
<div class="evento">
<div class="detalle-cabeza">
<div class="chips"><span class="chip">${h(e.category)}</span><span class="estado estado--${terminado ? 'finalizado' : estado === 'En curso' ? 'en-curso' : 'proximo'}">${h(estado)}</span></div>
<h1>${h(e.title)}</h1>
<p class="vigencia">${h(destacado)}</p>
${datos}
${terminado ? '' : `<div class="compartir"><a class="boton boton--primario" href="#como-llegar">Cómo llegar ↓</a><a class="boton boton--secundario" href="yuubus://event/${encodeURIComponent(e.id)}">Abrir en YuuBus</a></div>`}
</div>
<figure class="evento-cartel">${e.image ? `<img src="${h(e.image)}" alt="${h(e.imageAlt)}" width="${p.og?.width ?? 1200}" height="${p.og?.height ?? 1500}" fetchpriority="high" referrerpolicy="no-referrer">` : ''}</figure>
</div>
<section class="bloque" aria-labelledby="t-que"><h2 id="t-que">Qué hay</h2>${parrafos}</section>
${llegar}
${principales}
<section class="bloque compartir" aria-label="Compartir evento"><div><h2>Comparte el plan</h2><p>El evento y cómo llegar, en un mismo enlace.</p></div><button class="boton boton--secundario" type="button" data-compartir data-url="${url}" data-titulo="${h(e.title)}">Compartir enlace</button><a class="boton boton--secundario" href="${whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a><p role="status" data-compartir-estado></p></section>
<p class="aviso">${e.source ? `<a href="${h(e.source)}" target="_blank" rel="noopener noreferrer">Fuente del evento ↗</a>. ` : ''}Información de la agenda de YuuBus. Los datos pueden cambiar; confirma con el organizador. ¿Aún no tienes la app? <a href="${PLAY_URL}" target="_blank" rel="noopener noreferrer">Descárgala para Android</a>.</p>
</main>`

  return page({
    section: 'eventos',
    title: `${p.titulo} | YuuBus`,
    description: terminado ? `Evento finalizado. ${p.descripcion}`.slice(0, 160) : p.descripcion,
    canonical: url,
    robots: indexar ? INDEX : NOINDEX,
    // Copia ligera de la portada si el build la generó; si no, la portada original.
    og: p.og ? { url: ORIGIN + p.og.url, width: p.og.width, height: p.og.height, alt: e.imageAlt } : e.image ? { url: e.image, alt: e.imageAlt } : undefined,
    type: 'article',
    structuredData: [breadcrumbs([['Inicio', '/'], ['Eventos', '/eventos/'], [e.title, `/eventos/${e.slug}/`]]), schemaEvent(e)],
    body,
    scripts: '<script type="module" src="/js/evento.js"></script>',
  })
}

// Para /eventos-cerca.json: eventos del piloto aún vigentes, con lo justo para enlazarlos
// desde las guías de lugar y las paradas principales.
export function eventosCerca(events, guia, now = new Date()) {
  return events.filter((e) => guia?.piloto?.[e.id] && e.coordinates && indexacion(e, now).estado !== 'Finalizado')
    .map((e) => ({ slug: e.slug, titulo: e.title, lat: e.coordinates.lat, lng: e.coordinates.lng, vigencia: vigencia(e, now).destacado }))
}
