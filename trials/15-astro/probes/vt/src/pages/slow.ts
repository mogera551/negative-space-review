export const GET = async ({ url }) => {
  const ms = Number(url.searchParams.get('ms') ?? 1000);
  await new Promise(r => setTimeout(r, ms));
  const t = url.searchParams.get('t') ?? 'slow';
  return new Response(`<!doctype html><html><head><title>${t}</title><meta name="astro-view-transitions-enabled" content="true"><meta name="astro-view-transitions-fallback" content="animate"></head><body><h1 id="h">${t}</h1></body></html>`, { headers: { 'content-type': 'text/html' } });
};
