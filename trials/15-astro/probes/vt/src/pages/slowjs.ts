export const GET = async ({ url }) => {
  const ms = Number(url.searchParams.get('ms') ?? 0);
  await new Promise(r => setTimeout(r, ms));
  const n = url.searchParams.get('n');
  return new Response(`(window.__order ??= []).push(${JSON.stringify(n)});`, { headers: { 'content-type': 'text/javascript' } });
};
