export async function GET({ session }) { return Response.json({ beforeRewrite: (await session.get('beforeRewrite')) ?? null, inTarget: (await session.get('inTarget')) ?? null }); }
