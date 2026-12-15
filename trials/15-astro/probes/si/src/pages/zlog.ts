export const GET = ({ url }) => {
  const g = globalThis as any;
  const out = JSON.stringify(g.__log ?? []);
  if (url.searchParams.has('clear')) g.__log = [];
  return new Response(out, { headers: { 'content-type': 'application/json' } });
};
