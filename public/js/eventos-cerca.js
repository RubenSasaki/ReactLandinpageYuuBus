// Guías de lugar y paradas principales → eventos vigentes a menos de 500 m.
// Los datos vienen de /eventos-cerca.json (agenda en vivo). Sin eventos, la sección sigue oculta.
const seccion = document.querySelector('[data-eventos-cerca]')
if (seccion) {
  const lat = Number(seccion.dataset.lat), lng = Number(seccion.dataset.lng), radio = Number(seccion.dataset.radio)
  const rad = Math.PI / 180
  const dist = (b) => {
    const x = Math.sin((b.lat - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - lng) * rad / 2) ** 2
    return 2 * 6371000 * Math.asin(Math.sqrt(x))
  }
  fetch('/eventos-cerca.json').then((r) => (r.ok ? r.json() : { eventos: [] })).then(({ eventos = [] }) => {
    const cerca = eventos.map((e) => ({ ...e, d: dist(e) })).filter((e) => e.d <= radio).sort((a, b) => a.d - b.d).slice(0, 4)
    if (!cerca.length) return
    const lista = seccion.querySelector('ul')
    for (const e of cerca) {
      const li = document.createElement('li')
      const a = document.createElement('a')
      a.href = `/eventos/${encodeURIComponent(e.slug)}/`
      a.textContent = e.titulo
      const s = document.createElement('span')
      s.className = 'derecha'
      s.textContent = `${e.vigencia} · a ${Math.round(e.d / 10) * 10} m`
      li.append(a, s)
      lista.append(li)
    }
    seccion.hidden = false
  }).catch(() => {})
}
