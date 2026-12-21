// Buscador de la portada: descarga /buscar.json solo al primer uso.
const input = document.querySelector('[data-buscador]')
const list = document.querySelector('[data-buscador-resultados]')
const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_]/g, ' ')
let items
async function load() {
  if (items) return items
  try { items = (await (await fetch('/buscar.json')).json()).map((i) => ({ ...i, k: fold(i.n) })) } catch { items = [] }
  return items
}
input?.addEventListener('focus', load, { once: true })
input?.addEventListener('input', async () => {
  const words = fold(input.value).split(/\s+/).filter(Boolean)
  list.replaceChildren()
  if (!words.length) return
  const found = (await load()).filter((i) => words.every((w) => i.k.includes(w) || i.k.includes(w.replace(/^([a-z]+)(\d+)$/, '$1 $2')))).slice(0, 8)
  for (const item of found) {
    const li = document.createElement('li'), a = document.createElement('a'), small = document.createElement('small')
    a.href = item.u
    a.textContent = item.n
    small.textContent = item.t
    a.append(small)
    li.append(a)
    list.append(li)
  }
  if (!found.length) {
    const li = document.createElement('li')
    li.textContent = 'Sin resultados. Prueba con el nombre de una colonia, parada o código de ruta.'
    list.append(li)
  }
})
