export const prerender = false;
export async function GET({ session, url }) {
  const mode = url.searchParams.get('mode');
  if (mode === 'init') { session.set('cart', ['old']); return Response.json({ ok: 1 }); }
  if (mode === 'delset') { session.delete('cart'); session.set('cart', ['new']); }
  if (mode === 'deldestroyset') { session.delete('cart'); session.destroy(); session.set('cart', ['new']); }
  if (mode === 'setonly') { session.set('cart', ['new']); }
  if (mode === 'loaddelset') { await session.get('cart'); session.delete('cart'); session.set('cart', ['new']); }
  const now = await session.get('cart');
  return Response.json({ mode, sameRequest: now });
}
