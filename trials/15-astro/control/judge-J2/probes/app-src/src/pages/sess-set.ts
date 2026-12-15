export async function GET({ session, url }) {
  if (url.searchParams.has('v')) { session.set('x', url.searchParams.get('v')); return new Response('set'); }
  return Response.json({ x: (await session.get('x')) ?? null });
}
