// View transitions probes, part 1 (links, fetch outcomes, forms)
import { chromium, startServer, sleep, log } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'prod';
const port = mode === 'dev' ? 47341 : 47340;
const s = await startServer('/home/user/arms/L2/probes/vt', mode, port);
const B = s.base;
const browser = await chromium.launch();
const R = {};
async function fresh(path = '/links', opts = {}) {
  const ctx = await browser.newContext(opts);
  const pg = await ctx.newPage();
  pg.__errs = [];
  pg.on('pageerror', e => pg.__errs.push('pageerror:' + e.message));
  pg.on('console', m => { if (m.type() === 'error' || m.text().includes('[astro]')) pg.__errs.push('console:' + m.text().slice(0, 150)); });
  await pg.goto(B + path);
  await pg.waitForLoadState('load');
  await sleep(300);
  await log(B);
  await pg.evaluate(() => { window.__events = []; window.__marker = 'same-doc'; });
  return { ctx, pg };
}
const state = (pg) => pg.evaluate(() => ({ url: location.pathname + location.search + location.hash, h: document.querySelector('#h')?.textContent ?? document.querySelector('h1')?.textContent, sameDoc: window.__marker === 'same-doc', events: window.__events, histLen: history.length, scrollY: Math.round(scrollY), state: history.state }));
async function run(id, fn) {
  try { R[id] = await fn(); } catch (e) { R[id] = { error: String(e).slice(0, 300) }; }
  console.log(id, JSON.stringify(R[id]));
}
async function clickAndSettle(pg, sel, ms = 1200, opts = {}) { await pg.click(sel, opts); await sleep(ms); }

await run('F-16 ctrl-click', async () => { const { ctx, pg } = await fresh(); const pages0 = ctx.pages().length; await clickAndSettle(pg, '#toB', 1200, { modifiers: ['Control'] }); const st = await state(pg); const r = { st, pages: ctx.pages().length - pages0, log: await log(B) }; await ctx.close(); return r; });
await run('F-17 target=_blank', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#tblank'); const r = { st: await state(pg), pages: ctx.pages().length, log: await log(B) }; await ctx.close(); return r; });
await run('F-18 download', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#dl'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-19 hash same page', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#hash'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-20 same url', async () => { const { ctx, pg } = await fresh(); const h0 = await pg.evaluate(() => history.length); await clickAndSettle(pg, '#same'); const r = { st: await state(pg), h0, log: await log(B) }; await ctx.close(); return r; });
await run('F-21 svg a', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#svga'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-15 area reload', async () => { const { ctx, pg } = await fresh(); await pg.click('#img', { position: { x: 10, y: 10 } }); await sleep(1200); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-15 button data-astro-reload in form', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#breload'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-30 form data-astro-history=replace', async () => { const { ctx, pg } = await fresh(); const h0 = await pg.evaluate(() => history.length); await clickAndSettle(pg, '#bhist'); const r = { h0, st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-22/F-23 dest without router', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#nr', 1500); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-24 404', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#s404'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-24 500', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#s500'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-25 redirect', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#redir'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-27 cross-origin redirect', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#redirx', 1500); const r = { st: await state(pg).catch(e => String(e)), url: pg.url(), log: await log(B) }; await ctx.close(); return r; });
await run('F-26 pdf', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#pdf', 1500); const r = { url: pg.url(), st: await state(pg).catch(e => String(e).slice(0, 80)), log: await log(B) }; await ctx.close(); return r; });
await run('N-16 javascript: link', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#js'); const r = { st: await state(pg), ran: await pg.evaluate(() => window.__jsran), log: await log(B) }; await ctx.close(); return r; });
await run('S-09 data-astro-history=Push', async () => { const { ctx, pg } = await fresh(); const h0 = await pg.evaluate(() => history.length); await clickAndSettle(pg, '#push'); const r = { h0, st: await state(pg) }; await ctx.close(); return r; });
await run('replace link', async () => { const { ctx, pg } = await fresh(); const h0 = await pg.evaluate(() => history.length); await clickAndSettle(pg, '#rep'); const r = { h0, st: await state(pg) }; await ctx.close(); return r; });
await run('F-51 fragment on other page', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#b2'); const r = { st: await state(pg), log: await log(B) }; await ctx.close(); return r; });
await run('F-50 scroll push/back', async () => { const { ctx, pg } = await fresh('/a'); await pg.evaluate(() => scrollTo(0, 1500)); await sleep(200); await pg.evaluate(() => document.querySelector('#bottom').click()); await sleep(1200); const afterPush = await state(pg); await pg.goBack(); await sleep(1200); const afterBack = await state(pg); await ctx.close(); return { afterPush: afterPush.scrollY, afterBack: afterBack.scrollY, url: afterBack.url, sameDoc: afterBack.sameDoc }; });
await run('W-01 network error', async () => { const { ctx, pg } = await fresh(); let n = 0; await pg.route('**/b', (route) => { n++; return n === 1 ? route.abort('failed') : route.continue(); }); await clickAndSettle(pg, '#toB', 1500); const r = { n, url: pg.url(), st: await state(pg).catch(e => String(e).slice(0, 80)), errs: pg.__errs }; await ctx.close(); return r; });
await run('P-01 offline', async () => { const { ctx, pg } = await fresh(); await ctx.setOffline(true); await clickAndSettle(pg, '#toB', 1500); const r = { url: pg.url(), st: await state(pg).catch(e => String(e).slice(0, 80)) }; await ctx.close(); return r; });
await run('W-02 hang', async () => { const { ctx, pg } = await fresh(); await clickAndSettle(pg, '#hang', 8000); const st1 = await state(pg); await clickAndSettle(pg, '#toB', 1500); const st2 = await state(pg); await ctx.close(); return { after8s: st1, thenClickB: st2 }; });
await run('W-03/W-05 click during slow fetch', async () => { const { ctx, pg } = await fresh(); await pg.click('#slow'); await sleep(200); await pg.click('#toB'); await sleep(2500); const r = { st: await state(pg), log: await log(B), errs: pg.__errs }; await ctx.close(); return r; });
await run('P-02 server continues after abort', async () => { const { ctx, pg } = await fresh(); await pg.click('#slow'); await sleep(200); await pg.click('#toB'); await sleep(2000); const r = { log: await log(B) }; await ctx.close(); return r; });
await run('W-04 back during slow fetch', async () => { const { ctx, pg } = await fresh('/c'); await pg.evaluate(() => document.querySelector('#toA').click()); await sleep(1000); await pg.evaluate(() => { location.hash = ''; }); await pg.evaluate(() => { const a = document.createElement('a'); a.id = 'slowx'; a.href = '/slow?ms=1500&t=slowpage'; document.body.append(a); a.click(); }); await sleep(200); await pg.goBack(); await sleep(2500); const r = { st: await state(pg) }; await ctx.close(); return r; });
await run('W-06 css 404', async () => { const { ctx, pg } = await fresh(); await pg.evaluate(() => (window).__navigate('/withcss?css=/missing.css')); await sleep(800); const r = { st: await state(pg) }; await ctx.close(); return r; });
await run('W-07 css never loads', async () => { const { ctx, pg } = await fresh(); pg.evaluate(() => (window).__navigate('/withcss?css=/hangcss')).catch(() => {}); await sleep(8000); const st1 = await state(pg); await pg.evaluate(() => document.querySelector('#toB').click()); await sleep(1500); const st2 = await state(pg); await ctx.close(); return { after8s: st1, thenClickB: st2 }; });
fs.writeFileSync(`/home/user/arms/L2/probes/out/vt1-${mode}.json`, JSON.stringify(R, null, 1));
await browser.close(); s.stop();
