export const prerender = false;
export async function GET({ session, url }) {
  const mode = url.searchParams.get('mode');
  if (mode === 'init') { session.set('obj', { n: 0 }); return Response.json({ ok: 1 }); }
  const o = await session.get('obj');
  o.n++;
  if (mode === 'other') session.set('other', 1);
  return Response.json({ mode, o });
}
