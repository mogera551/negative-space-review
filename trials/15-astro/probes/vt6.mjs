import { chromium, startServer, sleep, log } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'prod';
const s = await startServer('/home/user/arms/L2/probes/vt', mode, mode === 'dev' ? 47333 : 47332); const B = s.base;
const browser = await chromium.launch(); const R = {};
for (const id of ['sgetlower', 'sGETupper']) { const pg = await browser.newPage(); await pg.goto(B + '/form'); await log(B); await pg.click('#' + id); await sleep(1000); R['X-01 ' + id] = { url: await pg.evaluate(() => location.pathname + location.search), info: await pg.evaluate(() => document.querySelector('#info').textContent.slice(0, 40)), log: (await log(B)).map(x => x.m + ' ' + x.p) }; await pg.close(); }
{ const pg = await browser.newPage(); await pg.goto(B + '/a'); await pg.evaluate(() => (window).__navigate('/withcss?css=/ok.css')); await sleep(800); R['W-07 control: stylesheet that loads'] = await pg.evaluate(() => location.pathname + location.search + ' ' + document.querySelector('#h').textContent); await pg.close(); }
console.log(JSON.stringify(R, null, 1)); fs.writeFileSync(`/home/user/arms/L2/probes/out/vt6-${mode}.json`, JSON.stringify(R, null, 1));
await browser.close(); s.stop();
