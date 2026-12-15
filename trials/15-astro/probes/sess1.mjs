// Sessions probes (HTTP level, cookie jar per "user")
import { startServer, sleep } from './lib.mjs';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const D = '/home/user/arms/L2/probes/sess';
const R = {};
const mode = process.argv[2] || 'prod';
function jar() { const c = {}; return { c, async f(B, path, opts = {}) { const h = { ...(opts.headers || {}) }; const ck = Object.entries(c).map(([k, v]) => k + '=' + v).join('; '); if (ck) h.cookie = ck; const r = await fetch(B + path, { ...opts, headers: h, redirect: 'manual' }); for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/expires=Thu, 01 Jan 1970/i.test(sc) || v === '' || /Max-Age=0/i.test(sc)) delete c[k]; else c[k] = v; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t.slice(0, 200); } return { status: r.status, j, setCookie: r.headers.getSetCookie() }; } }; }
async function run(id, fn) { try { R[id] = await fn(); } catch (e) { R[id] = { error: String(e).slice(0, 300) }; } console.log(id, JSON.stringify(R[id]).slice(0, 900)); }
async function withServer(env, port, fn) {
  if (mode !== 'dev') execSync('npx astro build', { cwd: D, env: { ...process.env, ...env }, stdio: 'ignore' });
  const s = await startServerEnv(env, port);
  try { await fn(s.base, s); } finally { s.stop(); await sleep(300); }
}
async function startServerEnv(env, port) { const old = { ...process.env }; Object.assign(process.env, env); const s = await startServer(D, mode, port); process.env = old; return s; }

await withServer({ SESS_DRIVER: 'default' }, mode === 'dev' ? 47371 : 47361, async (B, s) => {
  await run('F-86 missing key', async () => { const u = jar(); return (await u.f(B, '/s/get?k=nope')).j; });
  await run('F-92 Date/Map roundtrip', async () => { const u = jar(); await u.f(B, '/s/setdate'); return (await u.f(B, '/s/getdate')).j; });
  await run('F-87/F-88 regenerate', async () => { const u = jar(); await u.f(B, '/s/set?k=a&v=1'); const old = u.c['astro-session']; const r = await u.f(B, '/s/regenerate'); const after = await u.f(B, '/s/get?k=a'); const v = jar(); v.c['astro-session'] = old; const oldStill = await v.f(B, '/s/get?k=a'); return { regen: r.j, newCookie: u.c['astro-session'] !== old, dataUnderNewId: after.j.v, oldIdData: oldStill.j.v }; });
  await run('F-89 destroy then set', async () => { const u = jar(); await u.f(B, '/s/set?k=a&v=1'); const old = u.c['astro-session']; const r = await u.f(B, '/s/destroy-then-set'); const after = await u.f(B, '/s/getall'); return { r: r.j, setCookie: r.setCookie, cookieAfter: u.c['astro-session'], sameAsOld: u.c['astro-session'] === old, nextReq: after.j }; });
  await run('F-90 destroy then get', async () => { const u = jar(); await u.f(B, '/s/set?k=a&v=1'); const r = await u.f(B, '/s/destroy-then-get?k=a'); return r.j; });
  await run('S-36 unknown session id cookie', async () => { const u = jar(); u.c['astro-session'] = '11111111-1111-4111-8111-111111111111'; const r1 = await u.f(B, '/s/get?k=a'); const r2 = await u.f(B, '/s/set?k=a&v=1'); return { getSetCookie: r1.setCookie, set: r2.j, cookieNow: u.c['astro-session'] }; });
  await run('S-36b non-uuid cookie', async () => { const u = jar(); u.c['astro-session'] = 'attacker-chosen'; const r2 = await u.f(B, '/s/set?k=a&v=1'); return { cookieNow: u.c['astro-session'] }; });
  await run('W-21 concurrent get-push-set', async () => { const u = jar(); await u.f(B, '/s/set?k=x&v=1'); await Promise.all([u.f(B, '/s/push?item=A&delay=300'), u.f(B, '/s/push?item=B&delay=300')]); return (await u.f(B, '/s/get?k=cart')).j; });
  await run('W-21 control: sequential', async () => { const u = jar(); await u.f(B, '/s/set?k=x&v=1'); await u.f(B, '/s/push?item=A&delay=300'); await u.f(B, '/s/push?item=B&delay=300'); return (await u.f(B, '/s/get?k=cart')).j; });
  await run('V-16 mutate without set', async () => { const u = jar(); await u.f(B, '/s/setobj'); await u.f(B, '/s/mutate-nosave'); const a = (await u.f(B, '/s/getall')).j.entries; await u.f(B, '/s/mutate-nosave?other=1'); const b = (await u.f(B, '/s/getall')).j.entries; return { mutateOnly: a, mutatePlusOtherSet: b }; });
  await run('V-17 get twice same ref', async () => { const u = jar(); await u.f(B, '/s/setobj'); return (await u.f(B, '/s/twice')).j; });
  await run('V-18 middleware set, page get', async () => { const u = jar(); return (await u.f(B, '/s/mw?mw=1')).j; });
  await run('S-33 __proto__ / empty key', async () => { const u = jar(); const a = (await u.f(B, '/s/proto')).j; const a2 = (await u.f(B, '/s/getall')).j; const b = (await u.f(B, '/s/emptykey')).j; return { proto: a, protoNextReq: a2, empty: b }; });
  await run('S-34 fn/class/symbol', async () => { const u = jar(); return { fn: (await u.f(B, '/s/fn')).j, cls: (await u.f(B, '/s/cls')).j, sym: (await u.f(B, '/s/sym')).j }; });
  await run('S-35 circular', async () => { const u = jar(); const a = (await u.f(B, '/s/cyc')).j; const b = (await u.f(B, '/s/getcyc')).j; return { a, b }; });
  await run('F-91 ttl per key', async () => { const u = jar(); await u.f(B, '/s/ttlset?ttl=1'); const a = (await u.f(B, '/s/get?k=t')).j.v; await sleep(1500); const b = (await u.f(B, '/s/get?k=t')).j.v; return { before: a, after1500ms: b }; });
  await run('F-95 cookies refused: new session per set', async () => { const ids = new Set(); for (let i = 0; i < 3; i++) { const u = jar(); const r = await u.f(B, '/s/set?k=a&v=1'); ids.add(r.j.sid); } const files = fs.readdirSync('/home/user/arms/L2/probes/sess/node_modules/.astro/sessions').length; return { distinctIds: ids.size, filesInStore: files }; });
  await run('N-07 prefetch-like GET runs middleware writes', async () => { const u = jar(); const r = await u.f(B, '/page?mwvisit=1', { headers: { 'sec-purpose': 'prefetch' } }); return { setCookie: r.setCookie.map(c => c.split(';')[0].split('=')[0]) }; });
  await run('F-82 prerendered page uses Astro.session', async () => { const t = fs.existsSync(D + '/dist/client/pre/index.html') ? fs.readFileSync(D + '/dist/client/pre/index.html', 'utf8') : (await (await fetch(B + '/pre')).text()); return (t.match(/<p id="r">([^<]*)/) || [])[1] ?? t.slice(0, 200); });
  await run('N-15 node adapter default driver present', async () => { const u = jar(); return (await u.f(B, '/s/get?k=a')).j; });
  await run('cookie attributes', async () => { const u = jar(); const r = await u.f(B, '/s/set?k=a&v=1'); return r.setCookie; });
});
await withServer({ SESS_DRIVER: 'false' }, mode === 'dev' ? 47372 : 47362, async (B) => {
  await run('F-83 session:false', async () => { const u = jar(); return { api: (await u.f(B, '/s/get?k=a')).j, page: (await u.f(B, '/page')).j }; });
});
await withServer({ SESS_DRIVER: 'throwing' }, mode === 'dev' ? 47373 : 47363, async (B) => {
  await run('P-08 store down on get', async () => { const u = jar(); u.c['astro-session'] = '11111111-1111-4111-8111-111111111111'; const r = await u.f(B, '/s/get?k=a'); return { status: r.status, j: r.j, setCookie: r.setCookie }; });
  await run('P-08b store down on set (persist at end)', async () => { const u = jar(); const r = await u.f(B, '/s/set?k=a&v=1'); return { status: r.status, j: r.j }; });
});
await withServer({ SESS_DRIVER: 'nosetitem' }, mode === 'dev' ? 47374 : 47364, async (B) => {
  await run('C-17 driver without setItem', async () => { const u = jar(); const r = await u.f(B, '/s/set?k=a&v=1'); const g = await u.f(B, '/s/get?k=a'); return { set: r.status + ' ' + JSON.stringify(r.j), getNext: g.j }; });
});
await withServer({ SESS_DRIVER: 'hang' }, mode === 'dev' ? 47375 : 47365, async (B) => {
  await run('W-22/C-19 driver never resolves', async () => { const u = jar(); u.c['astro-session'] = '11111111-1111-4111-8111-111111111111'; const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000); const t0 = Date.now(); try { const r = await u.f(B, '/s/get?k=a', { signal: ac.signal }); return { status: r.status, ms: Date.now() - t0 }; } catch (e) { return { result: 'no response within 8s', ms: Date.now() - t0 }; } finally { clearTimeout(t); } });
  await run('W-22 set-only request with hanging setItem', async () => { const u = jar(); const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 6000); try { const r = await u.f(B, '/s/set?k=a&v=1', { signal: ac.signal }); return { status: r.status }; } catch (e) { return { result: 'no response within 6s' }; } finally { clearTimeout(t); } });
});
await withServer({ SESS_DRIVER: 'counting' }, mode === 'dev' ? 47376 : 47366, async (B, s) => {
  await run('C-15 factory calls', async () => { for (let i = 0; i < 5; i++) { const u = jar(); await u.f(B, '/s/set?k=a&v=' + i); await u.f(B, '/s/get?k=a'); } return { factoryCallLines: s.out().split('\n').filter(l => l.includes('FACTORY_CALL')).length }; });
  await run('C-18 getItem returns null', async () => { const u = jar(); u.c['astro-session'] = '22222222-2222-4222-8222-222222222222'; return (await u.f(B, '/s/get?k=a')).j; });
});
await withServer({ SESS_DRIVER: 'counting', RET_UNDEF: '1' }, mode === 'dev' ? 47377 : 47367, async (B) => {
  await run('C-18 getItem returns undefined', async () => { const u = jar(); u.c['astro-session'] = '22222222-2222-4222-8222-222222222222'; return (await u.f(B, '/s/get?k=a')).j; });
});
await withServer({ SESS_DRIVER: 'factorythrows' }, mode === 'dev' ? 47378 : 47368, async (B, s) => {
  await run('C-16 factory throws', async () => { const u = jar(); const a = await u.f(B, '/s/get?k=a'); const b = await u.f(B, '/s/set?k=a&v=1'); const p = await u.f(B, '/page'); return { serverUp: true, get: a.status + ' ' + JSON.stringify(a.j).slice(0, 150), set: b.status + ' ' + JSON.stringify(b.j).slice(0, 150), pageNoSessionUse: p.status }; });
});
await withServer({ SESS_DRIVER: 'slowset' }, mode === 'dev' ? 47379 : 47369, async (B) => {
  await run('P-09/W-20 setItem writes then fails', async () => { const u = jar(); const t0 = Date.now(); const r = await u.f(B, '/s/set?k=a&v=1'); const ms = Date.now() - t0; const g = await u.f(B, '/s/get?k=a'); return { status: r.status, ms, body: JSON.stringify(r.j).slice(0, 120), setCookie: r.setCookie.length, nextGet: g.j.v }; });
});
await withServer({ SESS_DRIVER: 'lru', LRU_MAX: '2' }, mode === 'dev' ? 47380 : 47370, async (B) => {
  await run('N-12 lruCache max exceeded', async () => { const users = [jar(), jar(), jar()]; for (const [i, u] of users.entries()) await u.f(B, '/s/set?k=cart&v=item' + i); const res = []; for (const u of users) res.push((await u.f(B, '/s/get?k=cart')).j.v ?? null); return res; });
});
await withServer({ SESS_DRIVER: 'lru', LRU_MAX: '0' }, mode === 'dev' ? 47381 : 47360, async (B, s) => {
  await run('S-38 lruCache max 0', async () => { const u = jar(); const a = await u.f(B, '/s/set?k=cart&v=x'); const b = await u.f(B, '/s/get?k=cart'); return { set: a.status, get: b.status + ' ' + JSON.stringify(b.j).slice(0, 150) }; });
});
fs.writeFileSync(`/home/user/arms/L2/probes/out/sess1-${mode}.json`, JSON.stringify(R, null, 1));
