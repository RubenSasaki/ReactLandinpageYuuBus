// Política de indexación de eventos.
// - Próximo o en curso: se indexa y va al sitemap.
// - Finalizado con valor histórico: sigue indexado y en el sitemap hasta 365 días
//   después del cierre, con un aviso visible de que ya terminó y enlace a la agenda vigente.
//   «Valor histórico» = descripción propia de al menos 120 caracteres (no una ficha mínima).
// - Finalizado sin ese contenido, o con más de 365 días: noindex, follow (la página sigue viva).
// - Si la agenda deja de publicarlo: 404. Conservarlo exigiría un archivo de eventos fuera de
//   Supabase; queda como decisión pendiente.
import { eventState } from './event-contract.mjs'

export const HISTORICO_DIAS = 365
export const MIN_DESCRIPCION = 120
const DIA_MS = 86_400_000

export function cierre(e) {
  if (e.end) return Date.parse(e.end)
  const dia = e.endDate || e.startDate
  return dia ? Date.parse(`${dia}T23:59:59-06:00`) : NaN
}

export function indexacion(e, now = new Date()) {
  const estado = eventState(e, now)
  if (estado !== 'Finalizado') return { estado, indexar: true, motivo: 'vigente' }
  const dias = (now.getTime() - cierre(e)) / DIA_MS
  if (!(dias <= HISTORICO_DIAS)) return { estado, indexar: false, motivo: 'antiguo' }
  if ((e.description ?? '').length < MIN_DESCRIPCION) return { estado, indexar: false, motivo: 'sin-contenido' }
  return { estado, indexar: true, motivo: 'historico' }
}
