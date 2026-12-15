import { bump } from '@/lib/store'
export async function GET() {
  const port = process.env.PORT || '3101'
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/p/counter?k=apidata`, { cache: 'force-cache' })
    return Response.json({ up: (await r.json()).n, gen: bump('apidata-gen') })
  } catch (e: any) { return Response.json({ err: e.message, gen: bump('apidata-gen') }) }
}
