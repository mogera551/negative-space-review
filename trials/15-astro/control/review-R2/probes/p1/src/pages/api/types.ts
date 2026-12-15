export async function GET({ session, url }) {
  if (url.searchParams.get('step') === 'set') {
    session.set('v', { d: new Date(0), m: new Map([['a', 1]]), s: new Set([1]), u: new URL('http://e.com/x'), big: 10n, re: /x/g, inf: Infinity, undef: undefined, nested: [new Date(1)] });
    return Response.json({ ok: 1 });
  }
  const v = await session.get('v');
  const desc = (x) => x instanceof Date ? 'Date' : x instanceof Map ? 'Map' : x instanceof Set ? 'Set' : x instanceof URL ? 'URL' : x instanceof RegExp ? 'RegExp' : typeof x;
  return Response.json(Object.fromEntries(Object.entries(v ?? {}).map(([k, x]) => [k, desc(x) + ':' + String(x)])));
}
