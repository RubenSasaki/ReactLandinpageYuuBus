// Página /planea/: elegir origen y destino y mostrar las opciones del motor.
// Los datos (/planea.json, ~55 KB comprimido) se bajan al entrar a la página.
// «Mi ubicación» nunca se guarda ni va en la dirección de la página.
import { preparar, planear, buscarLugar, pasaje } from './planea-motor.js'

const $ = (s, el = document) => el.querySelector(s)
const raiz = $('[data-planea]')
const form = $('[data-planea-form]', raiz)
const estado = $('[data-planea-estado]', raiz)
const lista = $('[data-planea-resultados]', raiz)
const elegido = { de: null, a: null }
let red = null

const esNoche = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 4
const minutos = (m) => Math.max(1, Math.round(m))
const el = (tag, attrs = {}, ...hijos) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v
    else if (k === 'style') e.setAttribute('style', v)
    else e.setAttribute(k, v)
  }
  for (const h of hijos.flat()) if (h != null && h !== false) e.append(h instanceof Node ? h : String(h))
  return e
}

async function cargar() {
  if (red) return red
  estado.textContent = 'Cargando rutas…'
  try {
    red = preparar(await (await fetch('/planea.json')).json())
    estado.textContent = ''
  } catch {
    estado.textContent = 'No pudimos cargar las rutas. Revisa tu conexión y vuelve a intentar.'
  }
  return red
}

// ---- Autocompletado -------------------------------------------------------
for (const campo of ['de', 'a']) {
  const input = $(`[data-planea-input="${campo}"]`, raiz)
  const ul = $(`[data-planea-lista="${campo}"]`, raiz)
  let opciones = [], activa = -1
  const cerrar = () => { ul.hidden = true; activa = -1; input.removeAttribute('aria-activedescendant') }
  const elegir = (lugar) => { elegido[campo] = lugar; input.value = lugar.n; cerrar() }
  const pintar = () => {
    ul.replaceChildren(...opciones.map((l, i) => {
      const li = el('li', { role: 'option', id: `planea-${campo}-${i}`, 'aria-selected': String(i === activa) },
        l.n, el('small', {}, l.tipo === 'P' ? 'Parada' : 'Lugar'))
      li.addEventListener('mousedown', (ev) => { ev.preventDefault(); elegir(l) })
      return li
    }))
    ul.hidden = opciones.length === 0
    if (activa >= 0) input.setAttribute('aria-activedescendant', `planea-${campo}-${activa}`)
  }
  input.addEventListener('focus', cargar, { once: true })
  input.addEventListener('input', async () => {
    elegido[campo] = null
    await cargar()
    opciones = red ? buscarLugar(red, input.value) : []
    activa = -1
    pintar()
  })
  input.addEventListener('keydown', (ev) => {
    if (ul.hidden) return
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      activa = (activa + (ev.key === 'ArrowDown' ? 1 : -1) + opciones.length) % opciones.length
      pintar()
    } else if (ev.key === 'Enter' && activa >= 0) {
      ev.preventDefault(); elegir(opciones[activa])
    } else if (ev.key === 'Escape') cerrar()
  })
  input.addEventListener('blur', () => setTimeout(cerrar, 120))
}

$('[data-planea-cambiar]', raiz).addEventListener('click', () => {
  const de = $('[data-planea-input="de"]'), a = $('[data-planea-input="a"]')
  ;[de.value, a.value] = [a.value, de.value]
  ;[elegido.de, elegido.a] = [elegido.a, elegido.de]
})

$('[data-planea-gps]', raiz).addEventListener('click', () => {
  if (!navigator.geolocation) { estado.textContent = 'Tu navegador no comparte la ubicación.'; return }
  estado.textContent = 'Buscando tu ubicación…'
  navigator.geolocation.getCurrentPosition((pos) => {
    elegido.de = { n: 'Mi ubicación', ll: [pos.coords.latitude, pos.coords.longitude], tipo: 'GPS' }
    $('[data-planea-input="de"]').value = 'Mi ubicación'
    estado.textContent = ''
    if (elegido.a) form.requestSubmit()
  }, () => { estado.textContent = 'No pudimos obtener tu ubicación. Escribe tu colonia o una parada.' }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
})

// ---- Búsqueda -------------------------------------------------------------
form.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  await cargar()
  if (!red) return
  for (const campo of ['de', 'a']) {
    if (elegido[campo]) continue
    const texto = $(`[data-planea-input="${campo}"]`).value
    elegido[campo] = buscarLugar(red, texto, 1)[0] ?? null
    if (elegido[campo]) $(`[data-planea-input="${campo}"]`).value = elegido[campo].n
  }
  if (!elegido.de || !elegido.a) {
    estado.textContent = !elegido.de ? 'No encontramos el origen. Prueba con tu colonia o una parada cercana.' : 'No encontramos el destino. Prueba con otro nombre.'
    lista.replaceChildren()
    return
  }
  actualizarDireccion()
  mostrar(elegido.de, elegido.a)
})

function actualizarDireccion() {
  const p = new URLSearchParams()
  for (const campo of ['de', 'a']) {
    const l = elegido[campo]
    if (l?.slug) p.set(campo, `${l.tipo === 'P' ? 'parada' : 'lugar'}:${l.slug}`)
  }
  history.replaceState(null, '', p.size ? `?${p}` : location.pathname)
}

function mostrar(de, a) {
  const noche = esNoche()
  const usable = noche ? { ...red, sentidos: red.sentidos.filter((s) => s.ruta.noche) } : red
  const viajes = planear(usable, de.ll, a.ll)
  lista.replaceChildren(...viajes.map((v, i) => tarjeta(v, de, a, noche, i === 0)))
  estado.textContent = viajes.length
    ? `${viajes.length === 1 ? 'Una opción' : `${viajes.length} opciones`} de ${de.n} a ${a.n}${noche ? '. De noche sólo circulan la RC-14 y la RC-15.' : '.'}`
    : noche
      ? 'De noche sólo circulan la RC-14 y la RC-15, y ninguna te acerca. Prueba después de las 6 am.'
      : 'No encontramos un camión registrado que te lleve, ni con un transbordo. Prueba con una parada más cercana o revisa las rutas de la zona.'
  lista.querySelector('h2')?.focus()
}

// ---- Tarjeta de un viaje --------------------------------------------------
function chip(sentido) {
  return el('a', { class: 'chip-ruta', style: `--ruta:${sentido.ruta.color}`, href: `/rutas/${sentido.ruta.slug}/` }, sentido.ruta.code)
}

function tarjeta(v, de, a, noche, primero) {
  const pasos = []
  const camiones = v.tramos.length
  if (v.tipo === 'pie') {
    pasos.push(paso('pie', `Camina ${minutos(v.min)} min (${v.metros} m) hasta ${a.n}.`))
  } else {
    v.tramos.forEach((t, i) => {
      const subir = t.sentido.pts[t.desde], bajar = t.sentido.pts[t.hasta]
      const pie = i === 0 ? v.pieInicio : v.pieTransbordo
      if (i === 0 && pie > 25) pasos.push(paso('pie', `Camina ${minutos(pie / 80)} min (${Math.round(pie / 10) * 10} m) a la parada ${subir.n}.`))
      if (i === 1) pasos.push(paso('transbordo', pie > 25 ? `Camina ${Math.round(pie / 10) * 10} m a la parada ${subir.n} y cambia de camión.` : `En la parada ${subir.n}, cambia de camión.`))
      // Una ruta por renglón, con el letrero que trae el camión («hacia …»).
      const varias = t.alternativas.length > 1
      const rutas = el('ul', { class: 'planea-alts' }, t.alternativas.map((s) => el('li', {}, chip(s), `hacia ${s.hacia}`)))
      pasos.push(paso('camion', el('span', {}, varias ? `Toma cualquiera de estas ${t.alternativas.length} rutas:` : 'Toma esta ruta:', rutas),
        el('small', {}, `Bájate en ${bajar.n} · ${t.paradas} ${t.paradas === 1 ? 'parada' : 'paradas'}, unos ${minutos(t.min)} min a bordo.`), t.sentido.ruta.color))
    })
    if (v.pieFin > 25) pasos.push(paso('pie', `Camina ${minutos(v.pieFin / 80)} min (${Math.round(v.pieFin / 10) * 10} m) hasta ${a.n}.`))
  }
  const costo = v.tipo === 'pie' ? 'Gratis' : `$${pasaje(v, noche)}`
  const titulo = v.tipo === 'pie' ? 'A pie' : v.tipo === 'directo' ? 'Directo' : 'Con un transbordo'
  return el('li', { class: 'planea-viaje tarjeta' + (primero ? ' planea-viaje--mejor' : '') },
    el('h2', { tabindex: '-1' }, el('span', {}, titulo), el('span', { class: 'planea-cifras' }, `≈ ${minutos(v.min)} min`, el('span', {}, ' · ', costo, camiones > 1 ? ' (2 pasajes)' : ''))),
    v.tipo === 'pie' ? null : el('p', { class: 'nota' }, 'Tiempo aproximado: incluye caminar y esperar el camión.'),
    esquema(v, de, a),
    el('ol', { class: 'planea-pasos' }, pasos),
  )
}

function paso(tipo, texto, detalle, color) {
  return el('li', { class: `planea-paso planea-paso--${tipo}`, style: color ? `--ruta:${color}` : '' }, texto, detalle ?? null)
}

// Esquema del viaje: tramos en camión con el color de la ruta y a pie punteado.
function esquema(v, de, a) {
  const NS = 'http://www.w3.org/2000/svg'
  const tramos = v.tramos.map((t) => ({ color: t.sentido.ruta.color, pts: t.sentido.pts.slice(t.desde, t.hasta + 1).map((p) => p.ll) }))
  const todos = [de.ll, a.ll, ...tramos.flatMap((t) => t.pts)]
  const lat = todos.map((p) => p[0]), lng = todos.map((p) => p[1])
  const k = Math.cos(((Math.min(...lat) + Math.max(...lat)) / 2) * Math.PI / 180)
  const W = 320, H = 150, P = 14
  const ancho = Math.max(1e-4, (Math.max(...lng) - Math.min(...lng)) * k), alto = Math.max(1e-4, Math.max(...lat) - Math.min(...lat))
  const s = Math.min((W - 2 * P) / ancho, (H - 2 * P) / alto)
  const ox = (W - ancho * s) / 2, oy = (H - alto * s) / 2
  const xy = (p) => [ox + (p[1] - Math.min(...lng)) * k * s, oy + (Math.max(...lat) - p[0]) * s]
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'planea-esquema'); svg.setAttribute('aria-hidden', 'true')
  const linea = (pts, attrs) => {
    const l = document.createElementNS(NS, 'polyline')
    l.setAttribute('points', pts.map((p) => xy(p).map((n) => n.toFixed(1)).join(',')).join(' '))
    for (const [n, val] of Object.entries(attrs)) l.setAttribute(n, val)
    svg.append(l)
  }
  const pie = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round', class: 'planea-pie' }
  if (!tramos.length) linea([de.ll, a.ll], pie)
  else {
    linea([de.ll, tramos[0].pts[0]], pie)
    if (tramos[1]) linea([tramos[0].pts.at(-1), tramos[1].pts[0]], pie)
    linea([tramos.at(-1).pts.at(-1), a.ll], pie)
    for (const t of tramos) linea(t.pts, { fill: 'none', stroke: t.color, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  }
  const punto = (p, clase) => {
    const c = document.createElementNS(NS, 'circle'); const [x, y] = xy(p)
    c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', 7); c.setAttribute('class', clase)
    svg.append(c)
  }
  if (tramos[1]) punto(tramos[1].pts[0], 'planea-transbordo')
  punto(de.ll, 'planea-origen'); punto(a.ll, 'planea-destino')
  return svg
}

// ---- Llegar con origen o destino en la dirección (?a=lugar:zocalo) -------------
const params = new URLSearchParams(location.search)
if (params.has('de') || params.has('a')) {
  cargar().then(() => {
    if (!red) return
    for (const campo of ['de', 'a']) {
      const [tipo, slug] = (params.get(campo) ?? '').split(':')
      const lugar = red.lugares.find((l) => l.slug === slug && l.tipo === (tipo === 'parada' ? 'P' : 'L'))
      if (lugar) { elegido[campo] = lugar; $(`[data-planea-input="${campo}"]`).value = lugar.n }
    }
    if (elegido.de && elegido.a) form.requestSubmit()
    else $(`[data-planea-input="${elegido.a ? 'de' : 'a'}"]`).focus()
  })
}
