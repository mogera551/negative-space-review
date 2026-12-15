// cart example from sessions.mdx, with an artificial delay between get and set
export async function GET({ session, url }) {
  const cart = (await session.get('cart')) || [];
  await new Promise(r => setTimeout(r, Number(url.searchParams.get('d') ?? 0)));
  cart.push(url.searchParams.get('item'));
  session.set('cart', cart);
  return Response.json(cart);
}
