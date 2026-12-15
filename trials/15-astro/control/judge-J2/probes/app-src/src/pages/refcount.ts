export function GET({url}) { if (url.searchParams.has('reset')) globalThis.__refCount = 0; return Response.json({ n: globalThis.__refCount || 0 }); }
