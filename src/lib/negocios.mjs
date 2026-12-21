// Fichas de negocios: fuente propia (src/data/negocios.json), nunca POI de Mapbox.
import data from '../data/negocios.json' with { type: 'json' }
import { slugify } from './catalog.mjs'

export const MIN_INDEXABLE = 3 // el directorio no se indexa con menos fichas reales

export const CATEGORIAS = {
  comida: 'Comida', cafe: 'Café', mercado: 'Mercados', artesania: 'Artesanías',
  hospedaje: 'Hospedaje', servicios: 'Servicios', experiencias: 'Experiencias',
}

export function validarNegocio(n) {
  const errores = []
  if (typeof n?.id !== 'string' || !/^[a-z0-9-]{3,60}$/.test(n.id)) errores.push('id')
  if (typeof n?.nombre !== 'string' || !n.nombre.trim()) errores.push('nombre')
  if (!(n?.categoria in CATEGORIAS)) errores.push('categoria')
  if (!Number.isFinite(n?.lat) || !Number.isFinite(n?.lng)) errores.push('ubicación')
  if (typeof n?.patrocinado !== 'boolean') errores.push('patrocinado')
  if (n?.web && !/^https:\/\//.test(n.web)) errores.push('web')
  if (errores.length) throw Error(`Negocio inválido (${n?.id ?? '?'}): ${errores.join(', ')}`)
  return { ...n, slug: slugify(n.id) }
}

export function getNegocios(source = data) {
  const lista = (source.negocios ?? []).filter((n) => n.publicado === true).map(validarNegocio)
  // Orgánicos y patrocinados nunca se mezclan sin etiqueta: se devuelven separados.
  return {
    organicos: lista.filter((n) => !n.patrocinado).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    patrocinados: lista.filter((n) => n.patrocinado),
    total: lista.length,
  }
}
