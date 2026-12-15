export async function GET({ session, url }) {
  const id = url.searchParams.get('id');
  if (id) { await session.load(id); session.set('loaded', 'v'); return Response.json({ id: session.sessionID }); }
  return Response.json({ id: session.sessionID, loaded: (await session.get('loaded')) ?? null, after: session.sessionID });
}
