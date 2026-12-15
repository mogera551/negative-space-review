// F-81 の対照: 文書の例と同じ形で、Date.now を使わない(data3 との違いはここだけ)
export async function GET() {
  const r = await fetch('http://127.0.0.1:3302/', { cache: 'force-cache' })
  return Response.json({ up: (await r.json()).n })
}
