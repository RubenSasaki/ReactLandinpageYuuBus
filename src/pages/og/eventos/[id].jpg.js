import { portadasPiloto } from '../../../lib/og-eventos.mjs'

export async function getStaticPaths() {
  const portadas = await portadasPiloto()
  return [...portadas.keys()].map((id) => ({ params: { id } }))
}

export async function GET({ params }) {
  const img = (await portadasPiloto()).get(params.id)
  return new Response(img.data, { headers: { 'Content-Type': 'image/jpeg' } })
}
