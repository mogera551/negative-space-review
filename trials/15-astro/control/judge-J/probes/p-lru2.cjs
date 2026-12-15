const BASE = 'http://127.0.0.1:4321';
async function get(path, cookie) { const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {} }); return { body: await r.text(), sc: r.headers.getSetCookie() }; }
const ck = (sc) => (sc.find((c) => c.startsWith('astro-session=')) || '').split(';')[0];
(async () => {
  const cs = [];
  for (const it of ['s1', 's2', 's3']) { const r = await get('/ss/push?item=' + it); cs.push(ck(r.sc)); }
  for (let i = 0; i < 3; i++) console.log('== J05 lru max:2 session', i + 1, (await get('/ss/dump', cs[i])).body);
})();
