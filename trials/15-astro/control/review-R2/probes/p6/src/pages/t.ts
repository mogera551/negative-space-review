export async function GET({ session, url }) {
  const s = url.searchParams.get('s');
  if (s === 'set') { session.set('a', 1); session.set('b', 2, { ttl: 60 }); return Response.json({ ok: 1 }); }
  if (s === 'touch') { session.set('b', 3); return Response.json({ ok: 1 }); }
  return Response.json({ a: (await session.get('a')) ?? null, b: (await session.get('b')) ?? null, has_a: await session.has('a') });
}
