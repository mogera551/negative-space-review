export async function GET({ session, url }) {
  const id = url.searchParams.get('id');
  if (id) { await session.load(id); session.set('x', 'loaded:' + id); return Response.json({ loaded: id, sid: session.sessionID }); }
  return Response.json({ x: (await session.get('x')) ?? null, sid: session.sessionID });
}
