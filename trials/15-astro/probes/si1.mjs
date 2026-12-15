// Server islands probes
import { chromium, startServer, sleep, log } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'prod';
const port = mode === 'dev' ? 47351 : 47350;
const s = await startServer('/home/user/arms/L2/probes/si', mode, port);
const B = s.base;
const browser = await chromium.launch();
const R = {};
async function run(id, fn) { try { R[id] = await fn(); } catch (e) { R[id] = { error: String(e).slice(0, 300) }; } console.log(id, JSON.stringify(R[id]).slice(0, 1500)); }
async function open(path, opts = {}) { const ctx = await browser.newContext(opts); const pg = await ctx.newPage(); pg.__errs = []; pg.on('pageerror', e => pg.__errs.push(e.message.slice(0, 150))); pg.on('console', m => { if (m.type() === 'error') pg.__errs.push('console:' + m.text().slice(0, 150)); }); await log(B); await pg.goto(B + path); await sleep(1500); return { ctx, pg }; }
const islandUrls = (html) => [...html.matchAll(/fetch\("([^"]+)"/g)].map(m => m[1].replace(/\\u0026/g, '&'));

await run('props types (GET)', async () => { const { ctx, pg } = await open('/props-nobig'); const r = { props: await pg.evaluate(() => document.querySelector('#props')?.textContent ?? 'NO-ISLAND fb=' + !!document.querySelector('#fb')), errs: pg.__errs, log: await log(B) }; await ctx.close(); return r; });
await run('S-21 function prop', async () => { const res = await fetch(B + '/fn?k=fn'); const t = await res.text(); const u = islandUrls(t); let isl = null; if (u[0]) { const r2 = await fetch(B + u[0]); isl = r2.status + ' ' + (await r2.text()).slice(0, 300); } return { status: res.status, body: t.slice(0, 200), island: isl }; });
await run('S-22 circular prop', async () => { const res = await fetch(B + '/fn?k=cyc'); const t = await res.text(); return { status: res.status, body: t.replace(/\s+/g, ' ').slice(0, 300) }; });
await run('BigInt prop', async () => { const res = await fetch(B + '/props'); const t = await res.text(); return { status: res.status, body: t.replace(/\s+/g, ' ').slice(0, 300) }; });
await run('S-26 URL length boundary', async () => {
  const out = [];
  for (const pad of [0, 1000, 1300, 1400, 1500, 1700, 2500]) {
    const t = await (await fetch(B + '/props-pad?pad=' + pad)).text().catch(() => '');
  }
  return 'see si-pad';
});
await run('F-77 params/url/referer, S-29 same-named, F-81 nested, F-76 no fallback', async () => { const { ctx, pg } = await open('/avatars?user=7'); await sleep(1500); const r = { html: await pg.evaluate(() => document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '[script]').replace(/\s+/g, ' ').slice(0, 1500)), errs: pg.__errs, log: await log(B) }; await ctx.close(); return r; });
await run('F-76 no fallback: initial html', async () => { const t = await (await fetch(B + '/avatars')).text(); return t.replace(/<script[\s\S]*?<\/script>/g, '[script]').replace(/<link[^>]*>/g, '[link]').replace(/<style[\s\S]*?<\/style>/g, '').slice(0, 600); });
await run('P-05 island throws', async () => { const { ctx, pg } = await open('/throws'); const st = await pg.evaluate(() => ({ fb: !!document.querySelector('#fb'), body: document.body.innerText.slice(0, 200) })); const t = await (await fetch(B + '/throws')).text(); const u = islandUrls(t)[0]; const r2 = await fetch(B + u); const r = { st, endpoint: r2.status + ' ' + r2.headers.get('content-type') + ' ' + (await r2.text()).replace(/\s+/g, ' ').slice(0, 200), errs: pg.__errs }; await ctx.close(); return r; });
await run('P-07/N-09 tampered and replayed props', async () => {
  const t = await (await fetch(B + '/avatars')).text(); const u = islandUrls(t)[0];
  const ok = await fetch(B + u); const okBody = (await ok.text()).slice(0, 80);
  const url = new URL(B + u); const e = url.searchParams.get('e'); url.searchParams.set('e', e.slice(0, -4) + (e.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA'));
  const bad = await fetch(url); const replay = await fetch(B + u, { headers: { cookie: 'user=other' } });
  return { ok: ok.status + ' ' + okBody, tampered: bad.status + ' ' + bad.statusText, replayOtherUser: replay.status };
});
await run('W-17 island response hangs', async () => { const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.route('**/_server-islands/**', () => {}); await pg.goto(B + '/throws'); await sleep(6000); const r = { fbStill: await pg.evaluate(() => !!document.querySelector('#fb')) }; await ctx.close(); return r; });
await run('W-18 island request fails once (retry?)', async () => { const ctx = await browser.newContext(); const pg = await ctx.newPage(); let n = 0; await pg.route('**/_server-islands/**', (r) => { n++; return n === 1 ? r.abort('failed') : r.continue(); }); await pg.goto(B + '/routerisland'); await sleep(3000); const r = { requests: n, fbStill: await pg.evaluate(() => !!document.querySelector('#fb')) }; await ctx.close(); return r; });
await run('P-04 blocked by CSP-like abort', async () => { const ctx = await browser.newContext(); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.route('**/_server-islands/**', (r) => r.abort('blockedbyclient')); await pg.goto(B + '/routerisland'); await sleep(1500); const r = { fbStill: await pg.evaluate(() => !!document.querySelector('#fb')), errs }; await ctx.close(); return r; });
await run('P-06 truncated island response', async () => { const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.route('**/_server-islands/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<span class="avatar">trunc<b>bold' })); await pg.goto(B + '/routerisland'); await sleep(1500); const r = { html: await pg.evaluate(() => document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '[script]').slice(0, 300)) }; await ctx.close(); return r; });
await run('N-01 island on page reached by router', async () => { const { ctx, pg } = await open('/plain'); await pg.click('#toIsl'); await sleep(2000); const r = { html: await pg.evaluate(() => document.body.innerText.slice(0, 200)), log: await log(B) }; await ctx.close(); return r; });
await run('W-19 navigate away before island arrives', async () => { const { ctx, pg } = await open('/plain'); await pg.click('#toSlow'); await sleep(300); await pg.evaluate(() => document.querySelector('#toPlain').click()); await sleep(3000); const r = { h: await pg.evaluate(() => document.querySelector('#h').textContent), slot: await pg.evaluate(() => document.querySelector('#slot').innerHTML.slice(0, 200)), errs: pg.__errs }; await ctx.close(); return r; });
await run('W-19b slow->plain->slow quickly (prod: fresh host ids)', async () => { const { ctx, pg } = await open('/slow'); await pg.evaluate(() => document.querySelector('#toPlain').click()); await sleep(300); await pg.evaluate(() => document.querySelector('#toSlow').click()); await sleep(4000); const r = { slot: await pg.evaluate(() => document.querySelector('#slot').innerHTML.replace(/<script[\s\S]*?<\/script>/g, '[script]')), count: await pg.evaluate(() => document.querySelectorAll('.slow').length) }; await ctx.close(); return r; });
await run('F-80 cookie set in island', async () => { const { ctx, pg } = await open('/cookie'); const r = { cookies: (await ctx.cookies()).map(c => c.name + '=' + c.value) }; await ctx.close(); return r; });
await run('N-18 no JS', async () => { const { ctx, pg } = await open('/throws', { javaScriptEnabled: false }); const r = { fb: await pg.evaluate(() => !!document.querySelector('#fb')).catch(() => 'n/a') }; await ctx.close(); return r; });
await run('N-11 two session islands, no cookie yet', async () => { const { ctx, pg } = await open('/sess2'); await sleep(1500); const first = await pg.evaluate(() => [...document.querySelectorAll('.sess')].map(p => p.textContent)); const cookies = (await ctx.cookies()).map(c => c.name + '=' + c.value); await pg.goto(B + '/sess2'); await sleep(2000); const second = await pg.evaluate(() => [...document.querySelectorAll('.sess')].map(p => p.textContent)); const r = { first, cookies, second }; await ctx.close(); return r; });
await run('N-10 cache headers / Vary on personalized island', async () => { const t = await (await fetch(B + '/who', { headers: { cookie: 'user=alice' } })).text(); const u = islandUrls(t)[0]; const r1 = await fetch(B + u, { headers: { cookie: 'user=alice' } }); const r2 = await fetch(B + u, { headers: { cookie: 'user=bob' } }); return { sameUrlForAnyUser: true, cacheControl: r1.headers.get('cache-control'), vary: r1.headers.get('vary'), alice: (await r1.text()).trim(), bob: (await r2.text()).trim() }; });
await run('S-30 routePrefix vs user page', async () => 'see si2');
await run('prerendered page island', async () => { const { ctx, pg } = await open('/pre?user=9'); const r = { html: await pg.evaluate(() => document.body.innerText) }; await ctx.close(); return r; });
fs.writeFileSync(`/home/user/arms/L2/probes/out/si1-${mode}.json`, JSON.stringify(R, null, 1));
await browser.close(); s.stop();
