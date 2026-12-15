import { chromium, startServer, sleep, log } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'prod';
const s = await startServer('/home/user/arms/L2/probes/vt', mode, mode === 'dev' ? 47347 : 47346); const B = s.base;
const R = {};
const browser = await chromium.launch();
{ const pg = await browser.newPage(); await pg.goto(B + '/vtname'); R['V-10 user CSS vs transition:name'] = await pg.evaluate(() => getComputedStyle(document.querySelector('#x1')).viewTransitionName); 
  const autoName = await pg.evaluate(() => getComputedStyle(document.querySelector('#auto1')).viewTransitionName);
  // V-11: give #coll the same name as the auto-generated one via a page-level rule (simulates a user transition:name equal to an auto name)
  await pg.evaluate((n) => { const st = document.createElement('style'); st.textContent = `#coll { view-transition-name: ${n} !important; }`; document.head.append(st); }, autoName);
  const errs = []; pg.on('console', m => errs.push(m.text()));
  const r = await pg.evaluate(async () => { const out = {}; document.addEventListener('astro:before-swap', (e) => { e.viewTransition.ready.then(() => out.ready = 'ok', (err) => out.ready = 'rejected:' + err.message.slice(0, 60)); }, { once: true }); await (window).__navigate('/b'); await new Promise(r => setTimeout(r, 500)); return out; });
  R['V-11 user name equal to auto name'] = { autoName, ...r, errs: errs.filter(e => e.includes('duplicate')) };
  await pg.close(); }
{ const pg = await browser.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.goto(B + '/a'); await pg.evaluate(() => (window).__navigate('/rerun')); await sleep(500); R['F-46 data-astro-rerun without is:inline (TS syntax kept)'] = { rr: await pg.evaluate(() => window.__rr), errs }; await pg.close(); }
await browser.close();
// bfcache attempt: re-enable bfcache by dropping Playwright's default disabling flag
const b2 = await chromium.launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'] });
{ const ctx = await b2.newContext(); const pg = await ctx.newPage(); await pg.goto(B + '/a'); await sleep(300); await pg.evaluate(() => { window.__marker = 'same-doc'; window.__pl2 = 0; document.addEventListener('astro:page-load', () => window.__pl2++); window.addEventListener('pageshow', (e) => { window.__persisted = e.persisted; }); }); await pg.goto(B + '/norouter'); await sleep(500); await pg.goBack(); await sleep(1000); R['F-53 bfcache restore'] = await pg.evaluate(() => ({ marker: window.__marker, persisted: window.__persisted, pageLoadEventsAfterRestore: window.__pl2 })); await ctx.close(); }
await b2.close();
console.log(JSON.stringify(R, null, 1)); fs.writeFileSync(`/home/user/arms/L2/probes/out/vt4-${mode}.json`, JSON.stringify(R, null, 1)); s.stop();
