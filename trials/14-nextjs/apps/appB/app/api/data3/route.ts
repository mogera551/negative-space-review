// F-81 の対照: 文書の例と同じ形(force-cache の fetch を読む GET)
export async function GET() {
  const r = await fetch('http://127.0.0.1:3302/', { cache: 'force-cache' })
  return Response.json({ up: (await r.json()).n, at: Date.now() })
}
