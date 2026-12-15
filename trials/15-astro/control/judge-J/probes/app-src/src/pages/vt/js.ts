export const prerender = false;
export async function GET({ url }) {
  const n = url.searchParams.get('n'); const d = +(url.searchParams.get('d') || 0);
  await new Promise((r) => setTimeout(r, d));
  return new Response(`(window.order = window.order || []).push(${JSON.stringify(n)});`, { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
}
