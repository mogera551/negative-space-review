export async function GET({ session, url }) {
  const step = url.searchParams.get('step');
  if (step === 'init') { session.set('user', 'alice'); return Response.json({ ok: 1 }); }
  if (step === 'logout') { session.destroy(); session.set('flash', 'bye'); return Response.json({ ok: 1 }); }
  return Response.json({ user: (await session.get('user')) ?? null, flash: (await session.get('flash')) ?? null });
}
