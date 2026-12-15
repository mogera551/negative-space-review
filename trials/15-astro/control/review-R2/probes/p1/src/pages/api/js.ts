export async function GET({ url }) {
  const n = url.searchParams.get('n'); const d = Number(url.searchParams.get('d') || 0);
  await new Promise((r) => setTimeout(r, d));
  return new Response(`(window.__order ||= []).push('ext${n}');`, { headers: { 'content-type': 'text/javascript' } });
}
