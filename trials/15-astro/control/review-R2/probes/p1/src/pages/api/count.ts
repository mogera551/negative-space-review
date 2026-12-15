let posts = 0, gets = 0;
export async function POST() { posts++; return Response.json({ ok: true }); }
export async function GET({ url }) { if (url.searchParams.get('stats')) return Response.json({ posts, gets }); gets++; return new Response('<html><body>got</body></html>', { headers: { 'content-type': 'text/html' } }); }
