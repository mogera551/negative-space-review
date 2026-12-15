export const prerender = false;
export function GET() { return new Response('h1{color:red}', { headers: { 'content-type': 'text/css' } }); }
