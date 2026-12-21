import { getSiteData } from '../../../lib/site-data.mjs'
import { routeOgPng } from '../../../lib/og-image.mjs'

export async function getStaticPaths() {
  const { routes } = await getSiteData()
  return routes.map((route) => ({ params: { slug: route.slug }, props: { route } }))
}

export async function GET({ props }) {
  return new Response(await routeOgPng(props.route), { headers: { 'Content-Type': 'image/png' } })
}
