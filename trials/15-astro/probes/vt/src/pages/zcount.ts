export const GET = () => { const g = globalThis as any; return Response.json({ posts: g.__posts ?? 0, slowposts: g.__slowposts ?? 0 }); };
