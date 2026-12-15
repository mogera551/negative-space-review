export const prerender = false;
export function GET({ request }) {
  const host = request.headers.get('host');
  const port = host.split(':')[1];
  const other = host.startsWith('localhost') ? `127.0.0.1:${port}` : `localhost:${port}`;
  return new Response(null, { status: 302, headers: { location: `http://${other}/pf/ext` } });
}
