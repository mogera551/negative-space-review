export const prerender = false;
export async function GET({ session, url }) {
  const item = url.searchParams.get('item');
  const delay = +(url.searchParams.get('delay') || 0);
  const cart = (await session.get('cart')) || [];
  await new Promise((r) => setTimeout(r, delay));
  cart.push(item);
  session.set('cart', cart);
  return Response.json(cart);
}
