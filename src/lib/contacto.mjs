// Contacto comercial y de colaboración: mismos números y mensajes que el sitio publicado.
import { SUPPORT_EMAIL } from './chrome.mjs'

export const WHATSAPP = '529711462985'
export const MENSAJES = {
  advertise: 'Hola, vi YuuBus y me interesa conocer las opciones para agregar/promocionar mi negocio.',
  collaborate: 'Hola, me interesa colaborar con YuuBus.',
  general: 'Hola, quiero información sobre YuuBus.',
}
export const whatsapp = (intent, texto = MENSAJES[intent]) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`
export const correo = (intent) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(MENSAJES[intent])}&body=${encodeURIComponent(MENSAJES[intent])}`
