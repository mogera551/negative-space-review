export const hits = { n: 0 };
export async function GET() { return Response.json(globalThis.__hits || 0); }
