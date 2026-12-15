// global hit counter keyed by path; GET /hits returns json; GET /hits?reset=1 resets
export const prerender = false;
const g = globalThis;
g.__hits ??= {};
export function GET({ url }) {
  if (url.searchParams.has('reset')) g.__hits = {};
  return Response.json(g.__hits);
}
