// Compartir un evento: menú nativo del teléfono o copia del enlace.
const boton = document.querySelector('[data-compartir]')
const estado = document.querySelector('[data-compartir-estado]')
boton?.addEventListener('click', async () => {
  const { url, titulo } = boton.dataset
  try {
    if (navigator.share) { await navigator.share({ title: titulo, url }); return }
    await navigator.clipboard.writeText(url)
    if (estado) estado.textContent = 'Enlace copiado.'
  } catch (error) {
    if (error?.name !== 'AbortError' && estado) estado.textContent = 'No se pudo compartir. Copia la dirección de la página.'
  }
})
