import { chromium, startServer, sleep } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'prod';
const s = await startServer('/home/user/arms/L2/probes/vt', mode, mode === 'dev' ? 47349 : 47348); const B = s.base;
const browser = await chromium.launch(); const R = {};
for (const [from, to, id] of [['/q1', '/q2', 'X-11 persist name with double quote'], ['/q1', '/b', 'X-11 control: persist with quote, target page without it'], ['/a', '/b', 'X-11 control2: plain pages']]) {
  const pg = await browser.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message.slice(0, 120))); pg.on('console', m => { if (m.text().includes('[astro]')) errs.push(m.text().slice(0, 120)); });
  await pg.goto(B + from); await pg.evaluate(() => { window.__events = []; });
  await pg.evaluate((t) => (window).__navigate(t), to); await sleep(600);
  R[id] = { url: await pg.evaluate(() => location.pathname), h: await pg.evaluate(() => document.querySelector('#h')?.textContent), title: await pg.title(), events: await pg.evaluate(() => window.__events), errs };
  await pg.close();
}
console.log(JSON.stringify(R, null, 1)); fs.writeFileSync(`/home/user/arms/L2/probes/out/vt5-${mode}.json`, JSON.stringify(R, null, 1));
await browser.close(); s.stop();
