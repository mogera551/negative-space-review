export async function ALL({ request }) {
  let body = '';
  if (request.method !== 'GET') body = await request.text();
  const html = `<html><head><title>echo</title><meta name="astro-view-transitions-enabled" content="true"></head><body><pre id="echo">${request.method} ${new URL(request.url).search} ${request.headers.get('content-type')} BODY=${body.replace(/</g,'&lt;')}</pre></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html' } });
}
