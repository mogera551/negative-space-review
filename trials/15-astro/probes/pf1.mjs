// Prefetch probes across configs (prod build per config)
import { chromium, startServer, sleep, log } from './lib.mjs';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const D = '/home/user/arms/L2/probes/pf';
const mode = process.argv[2] || 'prod';
const only = process.argv[3];
const R = {};
const browser = await chromium.launch();
async function run(id, fn) { try { R[id] = await fn(); } catch (e) { R[id] = { error: String(e).slice(0, 300) }; } console.log(id, JSON.stringify(R[id]).slice(0, 1200)); }
const pre = (l) => l.filter(x => x.purpose === 'prefetch' || x.purpose.includes('prefetch')).map(x => x.p);
async function cfg(PF, port, fn, withApi = false) {
  if (only && only !== PF) return;
  if (withApi) fs.copyFileSync(D + '/api.astro.txt', D + '/src/pages/api.astro'); else if (fs.existsSync(D + '/src/pages/api.astro')) fs.unlinkSync(D + '/src/pages/api.astro');
  if (mode !== 'dev') execSync('npx astro build', { cwd: D, env: { ...process.env, PF }, stdio: 'ignore' });
  const old = { ...process.env }; process.env.PF = PF; const s = await startServer(D, mode, port); process.env = old;
  try { await fn(s.base); } finally { s.stop(); await sleep(300); }
}
async function page(B, path, opts = {}) { const ctx = await browser.newContext(opts); const pg = await ctx.newPage(); pg.__errs = []; pg.on('pageerror', e => pg.__errs.push(e.message)); await log(B); await pg.goto(B + path); await sleep(700); pg.__initial = pre(await log(B)); return { ctx, pg }; }
async function hoverAll(pg, ids, dwell = 300) { for (const id of ids) { await pg.hover('#' + id); await sleep(dwell); } await pg.mouse.move(0, 0); await sleep(300); }
const ids = ['plain', 'empty', 'hovr', 'true', 'false', 'tap', 'reload', 'logout', 'redirx'];

for (const [PF, port] of [['none', 47391], ['true', 47392], ['viewport', 47393], ['allfalse', 47394], ['false', 47396]]) {
  await cfg(PF, port, async (B) => {
    await run(`[${PF}] hover each link 300ms (ClientRouter page)`, async () => { const { ctx, pg } = await page(B, '/r'); const initial = pg.__initial; await hoverAll(pg, ids); const r = { initialAfterLoad: initial, afterHover: pre(await log(B)), loggedOut: undefined }; await ctx.close(); return r; });
    await run(`[${PF}] hover each link 300ms (page without ClientRouter)`, async () => { const { ctx, pg } = await page(B, '/r?norouter'); await hoverAll(pg, ids); const r = { afterHover: pre(await log(B)), errs: pg.__errs }; await ctx.close(); return r; });
    await run(`[${PF}] scroll to bottom (viewport)`, async () => { const { ctx, pg } = await page(B, '/r'); await pg.evaluate(() => scrollTo(0, 99999)); await sleep(800); const r = pre(await log(B)); await ctx.close(); return r; });
  });
}
await cfg('true', 47397, async (B) => {
  await run('F-62 quick hover 40ms vs 120ms (empty attr)', async () => { const { ctx, pg } = await page(B, '/r'); await pg.hover('#empty'); await sleep(40); await pg.mouse.move(0, 0); await sleep(300); const quick = pre(await log(B)); await pg.hover('#empty'); await sleep(120); await pg.mouse.move(0, 0); await sleep(300); const slow = pre(await log(B)); await ctx.close(); return { quick40: quick, dwell120: slow }; });
  await run('N-17 Tab focus passes quickly vs stays', async () => { const { ctx, pg } = await page(B, '/r'); await pg.focus('#plain'); await pg.keyboard.press('Tab'); await sleep(20); await pg.keyboard.press('Tab'); await sleep(300); const quick = pre(await log(B)); await pg.focus('#empty'); await sleep(200); const stay = pre(await log(B)); await ctx.close(); return { quickTabPastEmpty: quick, focusStay: stay }; });
  await run('F-63 tap: mousedown triggers', async () => { const { ctx, pg } = await page(B, '/r'); const box = await pg.locator('#tap').boundingBox(); await pg.mouse.move(box.x + 2, box.y + 2); await sleep(150); const afterHoverOnly = pre(await log(B)); await pg.mouse.down(); await sleep(150); const afterDown = pre(await log(B)); await pg.mouse.up(); await ctx.close(); return { afterHoverOnly, afterDown }; });
  await run('F-64 dynamically added link (viewport attr)', async () => { const { ctx, pg } = await page(B, '/r'); await pg.click('#add'); await sleep(900); const r = pre(await log(B)); await ctx.close(); return r; });
  await run('F-65 load strategy re-run after router nav', async () => { const { ctx, pg } = await page(B, '/r'); const first = pre(await log(B, false)); await log(B); await pg.evaluate(() => document.querySelector('#plain').click()); await sleep(800); await pg.evaluate(() => document.querySelector('#back').click()); await sleep(1200); const after = pre(await log(B)); await ctx.close(); return { afterReturn: after }; });
  await run('W-15 repeated hover same URL', async () => { const { ctx, pg } = await page(B, '/r'); for (let i = 0; i < 4; i++) { await pg.hover('#empty'); await sleep(200); await pg.mouse.move(0, 0); await sleep(100); } const r = pre(await log(B)); await ctx.close(); return r; });
  await run('F-67/F-66 slow connection emulation (CDP 2g)', async () => { const { ctx, pg } = await page(B, '/r'); const r = await pg.evaluate(() => ({ hasConnection: 'connection' in navigator, eff: navigator.connection?.effectiveType, saveData: navigator.connection?.saveData })); await ctx.close(); return r; });
});
await cfg('cp', 47398, async (B) => {
  await run('F-72/F-73/S-20 clientPrerender + prefetch() eagerness', async () => { const { ctx, pg } = await page(B, '/api'); const sup = await pg.evaluate(() => HTMLScriptElement.supports?.('speculationrules')); await pg.evaluate(() => { (window).__prefetch('/t1', { eagerness: 'bogus' }); (window).__prefetch('/t2', { eagerness: 'conservative' }); (window).__prefetch('/t3'); }); await sleep(1500); const scripts = await pg.evaluate(() => [...document.querySelectorAll('script[type=speculationrules]')].map(s => s.textContent.slice(0, 160))); const r = { speculationSupported: sup, scripts, requests: (await log(B)).map(x => x.p + '|' + x.purpose), errs: pg.__errs }; await ctx.close(); return r; });
}, true);
await cfg('true', 47390, async (B) => {
  await run('S-18 prefetch() cross-origin & F-70ish', async () => { const { ctx, pg } = await page(B, '/api'); const r = await pg.evaluate(() => { (window).__prefetch('http://localhost:' + location.port + '/t1'); (window).__prefetch('/t2', { eagerness: 'immediate' }); return [...document.querySelectorAll('link[rel=prefetch]')].map(l => l.getAttribute('href')); }); await sleep(800); const out = { links: r, req: pre(await log(B)) }; await ctx.close(); return out; });
  await run('W-14/F-74 router reuses prefetch (no cache headers)', async () => { const { ctx, pg } = await page(B, '/rc'); const box = await pg.locator('#tot11').boundingBox(); await pg.mouse.move(box.x + 2, box.y + 2); await pg.mouse.down(); await sleep(400); await pg.mouse.up(); await sleep(1000); const r = (await log(B)).map(x => x.p + '|' + x.purpose); await ctx.close(); return r; });
  await run('W-14/F-74 control: page with Cache-Control max-age', async () => { const { ctx, pg } = await page(B, '/rc'); const box = await pg.locator('#tocache').boundingBox(); await pg.mouse.move(box.x + 2, box.y + 2); await pg.mouse.down(); await sleep(400); await pg.mouse.up(); await sleep(1000); const r = (await log(B)).map(x => x.p + '|' + x.purpose); await ctx.close(); return r; });
  await run('W-14 click immediately (prefetch in flight)', async () => { const { ctx, pg } = await page(B, '/rc'); await pg.click('#tot11'); await sleep(1000); const r = (await log(B)).map(x => x.p + '|' + x.purpose); await ctx.close(); return r; });
}, true);
fs.writeFileSync(`/home/user/arms/L2/probes/out/pf1-${mode}${only ? '-' + only : ''}.json`, JSON.stringify(R, null, 1));
await browser.close();
