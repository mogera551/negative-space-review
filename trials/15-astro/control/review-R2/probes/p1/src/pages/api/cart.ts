export async function GET({ session, url }) {
  const item = url.searchParams.get('item');
  const cart = (await session.get('cart')) || [];
  if (item) { await new Promise((r) => setTimeout(r, 200)); cart.push(item); session.set('cart', cart); }
  return Response.json(cart);
}
