// Agenda de la portada: tres eventos vigentes desde /events-preview.json.
const box = document.querySelector('[data-agenda]')
const fmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' })
if (box) {
  fetch('/events-preview.json').then((r) => (r.ok ? r.json() : Promise.reject())).then(({ events }) => {
    if (!events?.length) return
    box.replaceChildren(...events.map((e) => {
      const article = document.createElement('article'), tag = document.createElement('span'), h3 = document.createElement('h3'), p = document.createElement('p'), a = document.createElement('a'), sr = document.createElement('span')
      article.className = 'tarjeta'
      tag.className = 'chip'
      tag.textContent = fmt.format(new Date(`${e.startDate}T12:00:00-06:00`))
      h3.textContent = e.title
      p.textContent = e.venue
      a.className = 'cubre'
      a.href = `/eventos/${e.slug}/`
      sr.className = 'sr-only'
      sr.textContent = `Ver ${e.title}`
      a.append(sr)
      article.append(tag, h3, p, a)
      return article
    }))
  }).catch(() => {})
}
