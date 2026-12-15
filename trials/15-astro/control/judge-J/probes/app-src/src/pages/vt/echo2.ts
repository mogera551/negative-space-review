export const prerender = false;
export async function POST() {
  globalThis.__echo = globalThis.__echo || [];
  globalThis.__echo.push({ m: 'POST', p: 'echo2-start' });
  await new Promise((r) => setTimeout(r, 300));
  return new Response('<!doctype html><html><head><meta name="astro-view-transitions-enabled" content="true"><title>E2</title></head><body><h1 id="h">E2</h1></body></html>', { headers: { 'content-type': 'text/html' } });
}
