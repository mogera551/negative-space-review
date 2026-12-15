export const prerender = false;
export async function POST({ request }) {
  globalThis.__echo = globalThis.__echo || [];
  globalThis.__echo.push({ m: 'POST', p: 'cut', processed: true });
  // processed; now lose the response: body stream errors after headers
  return new Response(new ReadableStream({ start(c) { c.error(new Error('cut')); } }), { headers: { 'content-type': 'text/html' } });
}
export function GET() {
  globalThis.__echo = globalThis.__echo || [];
  globalThis.__echo.push({ m: 'GET', p: 'cut' });
  return new Response('<!doctype html><html><head><meta name="astro-view-transitions-enabled" content="true"><title>CUTGET</title></head><body><h1 id="h">CUT GET</h1></body></html>', { headers: { 'content-type': 'text/html' } });
}
