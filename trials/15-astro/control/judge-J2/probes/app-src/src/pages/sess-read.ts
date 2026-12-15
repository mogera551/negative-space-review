export async function GET({ session }) {
  const r = {};
  for (const k of ['k1','k2','cart','x']) r[k] = (await session.get(k)) ?? null;
  return Response.json(r);
}
