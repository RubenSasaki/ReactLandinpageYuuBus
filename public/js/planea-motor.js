// Motor del planificador web de YuuBus: viajes directos y con un transbordo entre
// dos puntos, con las paradas registradas de cada sentido de ruta. Sin red ni
// dependencias; lo usan la página /planea/ y las pruebas (tests/planea.test.mjs).
//
// Tiempos aproximados: a pie 80 m/min (como en «cómo llegar») y en camión
// 250 m/min (~15 km/h con paradas y tráfico). La distancia en camión se mide
// parada a parada en línea recta, así que es una estimación, no un horario.

export const AJUSTES = {
  caminarMax: 700,        // m hasta la primera parada y desde la última
  transbordoMax: 300,     // m caminando entre dos paradas al transbordar
  pie: 80,                // m/min
  camion: 250,            // m/min
  pesoCaminar: 1.6,       // un minuto a pie cansa más que uno sentado
  castigoTransbordo: 9,   // min: bajar, caminar y esperar otro camión
  espera: 6,              // min promedio de espera en la parada
}

const RAD = Math.PI / 180
export function distancia(a, b) {
  const dLat = (b[0] - a[0]) * RAD, dLng = (b[1] - a[1]) * RAD
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x))
}

// Prepara los datos de /planea.json una sola vez: coordenadas en grados y
// distancia acumulada en cada sentido.
export function preparar(datos) {
  const sentidos = datos.d.map((s, k) => {
    const pts = s.p.map(([la, ln, n]) => ({ ll: [la / 1e5, ln / 1e5], n: datos.n[n] }))
    const acum = [0]
    for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + distancia(pts[i - 1].ll, pts[i].ll))
    const [id, code, nombre, color, slug, tarifa, noche] = datos.r[s.r]
    return { k, ruta: { id, code, nombre, color, slug, tarifa, noche }, hacia: s.h, pts, acum }
  })
  const lugares = datos.l.map(([n, la, ln, tipo, slug]) => ({ n, ll: [la / 1e5, ln / 1e5], tipo, slug }))
  return { sentidos, lugares, version: datos.v }
}

// Paradas de un sentido a menos de `max` m de un punto: [{ i, m }]
function cercanas(sentido, punto, max) {
  const out = []
  sentido.pts.forEach((p, i) => { const m = distancia(punto, p.ll); if (m <= max) out.push({ i, m }) })
  return out
}

const minPie = (m, a) => m / a.pie
const minCamion = (s, i, j, a) => (s.acum[j] - s.acum[i]) / a.camion

function tramo(s, i, j, a) {
  return { sentido: s, desde: i, hasta: j, paradas: j - i, min: minCamion(s, i, j, a) }
}

// Opciones de viaje de `origen` a `destino` ([lat, lng]), de la mejor a la peor.
export function planear(red, origen, destino, opciones = {}) {
  const a = { ...AJUSTES, ...opciones }
  const directa = distancia(origen, destino)
  const resultados = []
  if (directa < 450) {
    resultados.push({ tipo: 'pie', min: minPie(directa, a), metros: Math.round(directa), puntaje: minPie(directa, a) * a.pesoCaminar, tramos: [] })
  }
  const nO = new Map(), nD = new Map()
  for (const s of red.sentidos) {
    const o = cercanas(s, origen, a.caminarMax); if (o.length) nO.set(s, o)
    const d = cercanas(s, destino, a.caminarMax); if (d.length) nD.set(s, d)
  }

  // 1. Directos: subir en i (cerca del origen) y bajar en j > i (cerca del destino).
  for (const [s, os] of nO) {
    const ds = nD.get(s); if (!ds) continue
    let mejor = null
    for (const d of ds) for (const o of os) {
      if (d.i <= o.i) continue
      const p = (o.m + d.m) / a.pie * a.pesoCaminar + minCamion(s, o.i, d.i, a)
      if (!mejor || p < mejor.p) mejor = { p, o, d }
    }
    if (!mejor) continue
    const t = tramo(s, mejor.o.i, mejor.d.i, a)
    resultados.push({ tipo: 'directo', tramos: [t], pieInicio: mejor.o.m, pieFin: mejor.d.m,
      min: minPie(mejor.o.m + mejor.d.m, a) + t.min + a.espera, puntaje: mejor.p + a.espera })
  }

  // 2. Un transbordo: A desde el origen hasta k, caminar a m de B, B hasta el destino.
  for (const [A, os] of nO) {
    // Mejor costo para llegar a cada parada k de A (subiendo en alguna i < k).
    const llegar = new Array(A.pts.length).fill(null)
    let base = null
    for (let k = 0; k < A.pts.length; k++) {
      if (base && (!llegar[k] || base.c + A.acum[k] / a.camion < llegar[k].c)) llegar[k] = { c: base.c + A.acum[k] / a.camion, o: base.o }
      for (const o of os) if (o.i === k) {
        const c = o.m / a.pie * a.pesoCaminar - A.acum[k] / a.camion
        if (!base || c < base.c) base = { c, o }
      }
    }
    for (const [B, ds] of nD) {
      if (B.ruta.id === A.ruta.id) continue
      // Mejor costo desde cada parada m de B hasta el destino (bajando en j > m).
      const salir = new Array(B.pts.length).fill(null)
      let fin = null
      for (let m = B.pts.length - 1; m >= 0; m--) {
        if (fin) salir[m] = { c: fin.c - B.acum[m] / a.camion, d: fin.d }
        for (const d of ds) if (d.i === m) {
          const c = d.m / a.pie * a.pesoCaminar + B.acum[m] / a.camion
          if (!fin || c < fin.c) fin = { c, d }
        }
      }
      let mejor = null
      for (let k = 0; k < A.pts.length; k++) {
        if (!llegar[k]) continue
        for (let m = 0; m < B.pts.length; m++) {
          if (!salir[m]) continue
          // Descarte rápido antes de la distancia exacta (~330 m en Oaxaca).
          if (Math.abs(A.pts[k].ll[0] - B.pts[m].ll[0]) > 0.003 || Math.abs(A.pts[k].ll[1] - B.pts[m].ll[1]) > 0.0032) continue
          const cam = distancia(A.pts[k].ll, B.pts[m].ll)
          if (cam > a.transbordoMax) continue
          const p = llegar[k].c + cam / a.pie * a.pesoCaminar + salir[m].c
          if (!mejor || p < mejor.p) mejor = { p, k, m, cam, o: llegar[k].o, d: salir[m].d }
        }
      }
      if (!mejor) continue
      const t1 = tramo(A, mejor.o.i, mejor.k, a), t2 = tramo(B, mejor.m, mejor.d.i, a)
      resultados.push({ tipo: 'transbordo', tramos: [t1, t2], pieInicio: mejor.o.m, pieTransbordo: mejor.cam, pieFin: mejor.d.m,
        min: minPie(mejor.o.m + mejor.cam + mejor.d.m, a) + t1.min + t2.min + 2 * a.espera,
        puntaje: mejor.p + a.castigoTransbordo + 2 * a.espera })
    }
  }

  // Varias rutas que hacen el mismo viaje entre las mismas paradas van juntas
  // («toma la RA-04 o la RC-06»). Los transbordos sólo si ganan tiempo de verdad.
  resultados.sort((x, y) => x.puntaje - y.puntaje)
  const grupos = new Map()
  for (const r of resultados) {
    const clave = r.tipo + '|' + r.tramos.map((t) => t.sentido.pts[t.desde].n + '>' + t.sentido.pts[t.hasta].n).join('|')
    const g = grupos.get(clave)
    if (!g) { grupos.set(clave, { ...r, tramos: r.tramos.map((t) => ({ ...t, alternativas: [t.sentido] })) }); continue }
    if (r.puntaje - g.puntaje > 4) continue
    r.tramos.forEach((t, i) => { const alt = g.tramos[i].alternativas; if (!alt.some((x) => x.ruta.id === t.sentido.ruta.id)) alt.push(t.sentido) })
  }
  const salida = []
  const mejorDirecto = [...grupos.values()].find((r) => r.tipo === 'directo')
  const usadas = new Set()
  for (const r of grupos.values()) {
    if (r.tipo === 'transbordo' && mejorDirecto && r.puntaje > mejorDirecto.puntaje * 0.85) continue
    const clave = r.tramos.map((t) => t.sentido.ruta.id).join('>') || 'pie'
    if (usadas.has(clave)) continue
    usadas.add(clave)
    salida.push(r)
    if (salida.length >= 4) break
  }
  return salida
}

// Pasaje de un viaje: suma de la tarifa de cada camión (cada uno se paga aparte).
export function pasaje(viaje, noche = false) {
  return viaje.tramos.reduce((t, x) => t + (noche && x.sentido.ruta.noche ? x.sentido.ruta.noche : x.sentido.ruta.tarifa), 0)
}

const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function buscarLugar(red, texto, max = 8) {
  const palabras = fold(texto).split(/[^a-z0-9ñ]+/).filter(Boolean)
  if (!palabras.length) return []
  return red.lugares
    .map((l) => ({ l, k: fold(l.n) }))
    .filter(({ k }) => palabras.every((w) => k.includes(w)))
    .sort((x, y) => (x.k.startsWith(palabras[0]) ? 0 : 1) - (y.k.startsWith(palabras[0]) ? 0 : 1) || x.k.length - y.k.length)
    .slice(0, max)
    .map(({ l }) => l)
}
