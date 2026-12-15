export const prerender = false;
export function GET() { return Response.json(globalThis.__echo || []); }
export function DELETE() { globalThis.__echo = []; return new Response('ok'); }
