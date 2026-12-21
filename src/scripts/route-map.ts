// Mapa interactivo de una ruta. Reglas:
// 1. No se descarga nada hasta que la persona toca «Ver en mapa interactivo».
// 2. Sin WebGL2 no se intenta: se queda la vista esquemática con un mensaje claro.
// 3. Si en TIMEOUT_MS no está listo, se cancela y vuelve la vista esquemática.
// 4. El mapa nace ya encuadrado en la ruta: un solo juego de mosaicos.

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
export const TIMEOUT_MS = 10_000

type Stop = { id: string; name: string; lat: number; lng: number }
type MapData = { code: string; origin: string; destination: string; color: string; path: [number, number][]; stops: Stop[] }

export function hasWebGL2(doc: Document = document): boolean {
  try {
    const canvas = doc.createElement('canvas')
    return Boolean(canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

export function bounds(path: [number, number][]): [[number, number], [number, number]] {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
  for (const [lat, lng] of path) {
    minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat)
  }
  return [[minLng, minLat], [maxLng, maxLat]]
}

function readData(root: ParentNode): MapData | null {
  const node = root.querySelector('[data-route-map-data]')
  if (!node?.textContent) return null
  try {
    const data = JSON.parse(node.textContent)
    return Array.isArray(data.path) && data.path.length > 1 && Array.isArray(data.stops) ? data : null
  } catch {
    return null
  }
}

export function mountRouteMap(root: Document = document) {
  const block = root.querySelector<HTMLElement>('[data-route-map]')
  const stage = root.querySelector<HTMLElement>('[data-route-map-stage]')
  const canvas = root.querySelector<HTMLElement>('[data-route-map-canvas]')
  const button = root.querySelector<HTMLButtonElement>('[data-route-map-open]')
  const status = root.querySelector<HTMLElement>('[data-route-map-status]')
  const data = readData(root)
  if (!block || !stage || !canvas || !button) return
  const say = (text: string) => { if (status) status.textContent = text }

  if (!data) { button.hidden = true; return }
  if (!hasWebGL2(root)) {
    button.hidden = true
    say('Tu navegador no puede mostrar el mapa interactivo. Abajo están todas las paradas y en la app puedes ver la ruta completa.')
    return
  }

  let started = false
  button.addEventListener('click', async () => {
    if (started) return
    started = true
    button.disabled = true
    stage.classList.add('is-map-loading')
    say('Cargando mapa interactivo…')

    let map: any
    let settled = false
    const fail = (reason: string) => {
      if (settled) return
      settled = true
      try { map?.remove() } catch { /* el mapa pudo no haberse creado */ }
      stage.classList.remove('is-map-loading', 'is-map-ready')
      stage.classList.add('is-map-fallback')
      button.hidden = true
      say(reason)
    }
    const timer = window.setTimeout(
      () => fail('El mapa tardó demasiado en cargar. Se muestra el recorrido esquemático.'),
      TIMEOUT_MS,
    )

    try {
      // MapLibre busca su worker junto a su propio archivo; al empaquetar hay que darle la URL emitida.
      const [maplibre, worker] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl-worker.mjs?url').then((m) => m.default),
        // La hoja de estilos del mapa también se pide solo al tocar (no bloquea la página).
        import('maplibre-gl/dist/maplibre-gl.css?url').then((m) => new Promise<void>((resolve) => {
          const link = document.createElement('link')
          link.rel = 'stylesheet'
          link.href = m.default
          link.onload = link.onerror = () => resolve()
          document.head.append(link)
        })),
      ])
      if (settled) return
      maplibre.setWorkerUrl(worker)
      const line = data.path.map(([lat, lng]) => [lng, lat])
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      map = new maplibre.Map({
        container: canvas,
        style: STYLE_URL,
        bounds: bounds(data.path),
        fitBoundsOptions: { padding: window.innerWidth <= 620 ? 30 : 48, maxZoom: 15 },
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        touchPitch: false,
        fadeDuration: reduced ? 0 : 300,
      })
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right')
      // Un mosaico que falla no tumba el mapa; si falla el estilo, se vuelve al esquema.
      let styleReady = false
      map.once('style.load', () => { styleReady = true })
      map.on('error', () => {
        if (!styleReady) fail('El mapa interactivo no está disponible. Se muestra el recorrido esquemático.')
      })
      map.on('load', () => {
        map.addSource('yuubus-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } })
        map.addLayer({ id: 'yuubus-route-casing', type: 'line', source: 'yuubus-route', paint: { 'line-color': '#fffaf0', 'line-width': 9, 'line-opacity': 0.92 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
        map.addLayer({ id: 'yuubus-route-line', type: 'line', source: 'yuubus-route', paint: { 'line-color': data.color || '#F56A16', 'line-width': 5, 'line-opacity': 0.96 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
        map.addSource('yuubus-stops', { type: 'geojson', data: { type: 'FeatureCollection', features: data.stops.map((s) => ({ type: 'Feature', properties: { name: s.name }, geometry: { type: 'Point', coordinates: [s.lng, s.lat] } })) } })
        map.addLayer({ id: 'yuubus-stop-dots', type: 'circle', source: 'yuubus-stops', paint: { 'circle-radius': 4.5, 'circle-color': '#FFFFFF', 'circle-stroke-color': data.color || '#2D1B69', 'circle-stroke-width': 2 } })
        map.addLayer({ id: 'yuubus-stop-hit', type: 'circle', source: 'yuubus-stops', paint: { 'circle-radius': 14, 'circle-opacity': 0 } })
        map.on('click', 'yuubus-stop-hit', (event: any) => {
          const feature = event.features?.[0]
          if (!feature) return
          new maplibre.Popup({ closeButton: false, offset: 10, maxWidth: '240px' })
            .setLngLat(feature.geometry.coordinates)
            .setText(String(feature.properties?.name ?? 'Parada'))
            .addTo(map)
        })
        map.on('mouseenter', 'yuubus-stop-hit', () => { map.getCanvas().style.cursor = 'pointer' })
        map.on('mouseleave', 'yuubus-stop-hit', () => { map.getCanvas().style.cursor = '' })
      })
      map.once('idle', () => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        stage.classList.remove('is-map-loading')
        stage.classList.add('is-map-ready')
        block.classList.add('is-map-ready')
        map.resize()
        say(`Mapa interactivo de la ruta ${data.code}.`)
      })
    } catch {
      window.clearTimeout(timer)
      fail('El mapa interactivo no está disponible. Se muestra el recorrido esquemático.')
    }
  })
}
