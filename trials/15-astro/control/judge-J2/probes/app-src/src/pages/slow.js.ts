export async function GET({ url }) {
  await new Promise(r => setTimeout(r, Number(url.searchParams.get('d') ?? 600)));
  const tag = url.searchParams.get('t') ?? 'ext';
  return new Response(`(window.__order ||= []).push(${JSON.stringify(tag)});`, { headers: { 'content-type': 'text/javascript' } });
}
