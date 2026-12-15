export const prerender = false;
export function GET() { return Response.json(globalThis.__log || []); }
export function DELETE() { globalThis.__log = []; return new Response('cleared'); }
