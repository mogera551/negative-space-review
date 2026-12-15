export const prerender = false;
export async function GET({ session, url }) {
  const k = url.searchParams.get('k');
  const delay = +(url.searchParams.get('delay') || 0);
  const readFirst = url.searchParams.has('read');
  if (readFirst) await session.get('__x');
  await new Promise((r) => setTimeout(r, delay));
  session.set(k, 1);
  return Response.json({ k, id: session.sessionID });
}
