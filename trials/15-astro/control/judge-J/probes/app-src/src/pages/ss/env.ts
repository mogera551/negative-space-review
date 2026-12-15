export const prerender = false;
export async function GET({ session }) {
  session.set('x', 1);
  await session.get('x');
  return Response.json(globalThis.__envSeen || null);
}
