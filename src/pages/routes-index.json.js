import { getCatalog } from '../lib/catalog.mjs'
// Índice ligero de rutas para que el Worker enlace eventos con rutas sin salir a la red.
export async function GET() {
  const { routes } = await getCatalog()
  return Response.json(routes.map(({ id, code, slug, color, origin, destination }) => ({ id, code, slug, color, origin, destination })))
}
