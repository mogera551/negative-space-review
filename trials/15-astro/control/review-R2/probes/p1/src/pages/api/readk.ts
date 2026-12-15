export async function GET({ session }) { return Response.json({ k1: (await session.get('k1')) ?? null, k2: (await session.get('k2')) ?? null }); }
