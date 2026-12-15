export const prerender = false;
export async function GET({ session }) {
  const e = await session.entries();
  return Response.json({ id: session.sessionID, entries: e });
}
