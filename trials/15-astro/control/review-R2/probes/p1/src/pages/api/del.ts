export async function GET({ session }) { session.delete('flash'); return Response.json({ ok: 1 }); }
