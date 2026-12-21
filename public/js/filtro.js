// Filtro de directorios (rutas, paradas, lugares). Sin dependencias.
const input = document.querySelector('[data-filtro-input]')
const items = [...document.querySelectorAll('[data-filtro-item]')]
const count = document.querySelector('[data-filtro-count]')
const groups = [...document.querySelectorAll('[data-filtro-grupo]')]
const empty = document.querySelector('[data-filtro-vacio]')
const fold = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_]/g, ' ')
const label = count?.dataset.filtroCount || 'resultados'

function apply() {
  const words = fold(input.value).split(/\s+/).filter(Boolean)
  let visible = 0
  for (const item of items) {
    const haystack = fold(item.dataset.filtroItem)
    const show = words.every((w) => haystack.includes(w) || haystack.includes(w.replace(/^([a-z]+)(\d+)$/, '$1 $2')))
    item.hidden = !show
    if (show) visible++
  }
  for (const group of groups) group.hidden = ![...group.querySelectorAll('[data-filtro-item]')].some((i) => !i.hidden)
  if (count) count.textContent = `${visible} ${label}`
  if (empty) empty.hidden = visible > 0
}
input?.addEventListener('input', apply)
