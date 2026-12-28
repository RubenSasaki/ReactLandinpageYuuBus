// Esquema de la página de ruta: tocar una parada muestra su nombre (y enlace si
// tiene página propia); los botones muestran sólo la ida o sólo el regreso.
// Sin este archivo el esquema sigue siendo una imagen completa.
const raiz = document.querySelector('[data-ruta-esquema]')
if (raiz) {
  const info = raiz.querySelector('[data-re-info]')
  const original = info.innerHTML
  const marca = raiz.querySelector('[data-re-marca]')
  const circulos = [...raiz.querySelectorAll('.re-parada')]
  // Nombre, sentido y página de cada parada salen del propio círculo.
  const paradas = circulos.map((c) => {
    const [slug, rutas] = (c.dataset.h ?? '').split('|')
    return { n: c.querySelector('title')?.textContent ?? '', s: c.classList.contains('re-regreso') ? 'regreso' : 'ida', h: slug ? { slug, rutas: Number(rutas) } : null }
  })
  const botones = [...raiz.querySelectorAll('[data-re-sentido]')]
  raiz.classList.add('ruta-esquema--viva')
  raiz.querySelector('[data-re-sentidos]').hidden = false
  raiz.querySelector('[data-re-guia]').hidden = false
  let elegida = null

  const nodo = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto) e.textContent = texto; return e }
  function elegir(i) {
    elegida = i
    if (i == null) { info.innerHTML = original; marca.setAttribute('cx', -50); marca.setAttribute('cy', -50); return }
    const p = paradas[i], c = circulos[i]
    marca.setAttribute('cx', c.getAttribute('cx')); marca.setAttribute('cy', c.getAttribute('cy'))
    const orden = paradas.filter((x) => x.s === p.s).indexOf(p) + 1
    info.replaceChildren(nodo('strong', 're-nombre', p.n), nodo('span', '', `${p.s === 'ida' ? 'Ida' : 'Regreso'} · parada ${orden}`))
    if (p.h) {
      const a = nodo('a', '', `${p.h.rutas} rutas pasan aquí →`)
      a.href = `/paradas/${p.h.slug}/`
      info.append(a)
    }
  }
  circulos.forEach((c, i) => c.addEventListener('click', () => elegir(elegida === i ? null : i)))
  for (const b of botones) b.addEventListener('click', () => {
    const s = b.dataset.reSentido
    for (const x of botones) x.setAttribute('aria-pressed', String(x === b))
    raiz.dataset.sentido = s
    if (elegida != null && s && paradas[elegida].s !== s) elegir(null)
  })
}
