export const prerender = false;
export function GET() { return new Response('<!doctype html><title>JSONGET</title><h1 id="h">JSON GET page</h1>', { headers: { 'content-type': 'text/html' } }); }
export async function POST({ request }) { const t = await request.text(); return Response.json({ posted: t.length }); }
