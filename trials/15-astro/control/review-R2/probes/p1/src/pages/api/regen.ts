export async function GET({ session, url }) {
  const step = url.searchParams.get('step');
  if (step === 'init') { session.set('user', 'alice'); return Response.json({ id: session.sessionID }); }
  if (step === 'regen') { await session.regenerate(); return Response.json({ id: session.sessionID }); }
  return Response.json({ id: session.sessionID, user: (await session.get('user')) ?? null });
}
