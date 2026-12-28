// Red viva de la portada: tocar una ruta (en el mapa o en su chip) la resalta,
// acerca el mapa a su recorrido y muestra su tarjeta. Filtros por tipo de ruta.
// Sin este archivo el mapa sigue siendo una imagen completa.
const raiz = document.querySelector('[data-red]')
if (raiz) {
  const { W, H, rutas } = JSON.parse(raiz.dataset.redDatos)
  const svg = raiz.querySelector('[data-red-svg]')
  const tarjeta = raiz.querySelector('[data-red-tarjeta]')
  const guia = tarjeta.innerHTML
  const reset = raiz.querySelector('[data-red-reset]')
  const controles = raiz.querySelector('[data-red-controles]')
  const chips = [...raiz.querySelectorAll('[data-red-chip]')]
  const filtros = [...raiz.querySelectorAll('[data-red-familia]')]
  const grupos = [...raiz.querySelectorAll('.red-ruta')]
  const brillos = [...raiz.querySelectorAll('.red-brillo')]
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  controles.hidden = false
  raiz.classList.add('red--viva')

  let activa = null
  let caja = [0, 0, W, H]
  let animacion = 0

  // Acercamiento suave del viewBox, conservando la proporción del lienzo.
  function encuadrar(destino) {
    cancelAnimationFrame(animacion)
    const desde = [...caja], t0 = performance.now(), dur = quieto ? 0 : 520
    const paso = (t) => {
      const u = dur ? Math.min(1, (t - t0) / dur) : 1
      const e = 1 - (1 - u) ** 3
      caja = desde.map((v, i) => v + (destino[i] - v) * e)
      svg.setAttribute('viewBox', caja.map((n) => n.toFixed(1)).join(' '))
      if (u < 1) animacion = requestAnimationFrame(paso)
    }
    animacion = requestAnimationFrame(paso)
  }
  function cajaDe([x1, y1, x2, y2]) {
    const m = 34
    let w = x2 - x1 + m * 2, h = y2 - y1 + m * 2
    const prop = W / H
    if (w / h > prop) h = w / prop; else w = h * prop
    w = Math.max(w, W * 0.32); h = w / prop
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
    return [cx - w / 2, cy - h / 2, w, h]
  }

  const texto = (tag, clase, t) => { const e = document.createElement(tag); if (clase) e.className = clase; e.textContent = t; return e }
  function mostrarTarjeta(id) {
    const r = rutas[id]
    tarjeta.replaceChildren()
    const cabeza = document.createElement('div'); cabeza.className = 'red-tarjeta-cabeza'
    const codigo = texto('span', 'codigo', r.code); codigo.style.setProperty('--ruta', r.color)
    cabeza.append(codigo, texto('strong', '', r.nombre || `Ruta ${r.code}`))
    const acciones = document.createElement('div'); acciones.className = 'red-tarjeta-acciones'
    const ver = texto('a', 'boton boton--primario', 'Ver la ruta'); ver.href = `/rutas/${r.slug}/`
    const planea = texto('a', 'boton boton--secundario', 'Planear un viaje'); planea.href = '/planea/'
    acciones.append(ver, planea)
    tarjeta.append(cabeza, texto('p', '', `${r.origen} → ${r.destino}`), texto('p', 'red-tarjeta-datos', `${r.paradas} paradas · ${r.tarifa}`), acciones)
  }

  function elegir(id, { acercar = true } = {}) {
    activa = id
    raiz.classList.toggle('red--activa', Boolean(id))
    for (const g of grupos) g.classList.toggle('activa', g.dataset.ruta === id)
    for (const b of brillos) b.classList.toggle('activa', b.dataset.ruta === id)
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.redChip === id))
    reset.hidden = !id
    if (!id) { tarjeta.innerHTML = guia; encuadrar([0, 0, W, H]); return }
    mostrarTarjeta(id)
    if (acercar) encuadrar(cajaDe(rutas[id].caja))
    raiz.querySelector(`[data-red-chip="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: quieto ? 'auto' : 'smooth' })
  }

  // Vista previa al pasar el ratón; tocar fija la ruta.
  for (const g of grupos) {
    g.addEventListener('click', () => elegir(activa === g.dataset.ruta ? null : g.dataset.ruta))
    g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !activa) raiz.dataset.vista = g.dataset.ruta; marcarVista() })
    g.addEventListener('pointerleave', () => { delete raiz.dataset.vista; marcarVista() })
  }
  function marcarVista() {
    const v = activa ? null : raiz.dataset.vista
    raiz.classList.toggle('red--vista', Boolean(v))
    for (const g of grupos) g.classList.toggle('vista', g.dataset.ruta === v)
  }
  for (const c of chips) c.addEventListener('click', () => elegir(activa === c.dataset.redChip ? null : c.dataset.redChip))
  reset.addEventListener('click', () => elegir(null))
  for (const f of filtros) f.addEventListener('click', () => {
    const fam = f.dataset.redFamilia
    for (const x of filtros) x.setAttribute('aria-pressed', String(x === f))
    for (const g of grupos) g.classList.toggle('oculta', Boolean(fam) && g.dataset.familia !== fam)
    for (const b of brillos) b.classList.toggle('oculta', Boolean(fam) && !b.dataset.ruta.startsWith(fam))
    for (const c of chips) c.hidden = Boolean(fam) && c.dataset.familia !== fam
    if (activa && fam && !activa.startsWith(fam)) elegir(null)
  })
  raiz.addEventListener('keydown', (e) => { if (e.key === 'Escape' && activa) elegir(null) })
}
