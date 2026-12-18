import { getCatalog, routePreview } from '../lib/catalog.mjs'
export async function GET() {
  const { routes } = await getCatalog()
  return Response.json(routePreview(routes))
}
