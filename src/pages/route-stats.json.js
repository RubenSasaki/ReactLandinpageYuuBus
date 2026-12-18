import { getCatalog } from '../lib/catalog.mjs'
// Lo consume la portada actual; se genera en cada build desde el feed.
export async function GET() {
  const { routes } = await getCatalog()
  return Response.json({ routes: routes.length, stops: routes.reduce((sum, r) => sum + r.stopCount, 0) })
}
