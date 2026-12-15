import { chromium, startServer, sleep, log } from './lib.mjs';
import http from 'node:http';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const D = '/home/user/arms/L2/probes/pf';
const mode = process.argv[2] || 'prod';
const ext = []; const srv = http.createServer((q, r) => { ext.push(q.method + ' ' + q.url + ' ' + (q.headers['sec-purpose'] || '')); r.end('ext'); }).listen(47399, '127.0.0.1');
if (fs.existsSync(D + '/src/pages/api.astro')) fs.unlinkSync(D + '/src/pages/api.astro');
if (mode !== 'dev') execSync('npx astro build', { cwd: D, env: { ...process.env, PF: 'true' }, stdio: 'ignore' });
process.env.PF = 'true';
const s = await startServer(D, mode, mode === 'dev' ? 47389 : 47388); const B = s.base;
const browser = await chromium.launch(); const R = {};
const pre = (l) => l.filter(x => x.purpose.includes('prefetch')).map(x => x.p);
{ const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.goto(B + '/r'); await sleep(600); await pg.evaluate(() => document.getElementById('add').click()); await pg.evaluate(() => scrollTo(0, 0)); await sleep(900); R['F-64 dynamic link added, in viewport'] = pre(await log(B)); await ctx.close(); }
{ const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.goto(B.replace('127.0.0.1', 'localhost') + '/r'); await sleep(600); await log(B); await pg.hover('#redirx'); await sleep(800); R['N-05 redirect to other origin'] = { site: (await log(B)).map(x => x.p + '|' + x.purpose), externalServer: ext.slice() }; await ctx.close(); }
{ const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.goto(B + '/r'); await sleep(600); await log(B); await pg.hover('#ext'); await sleep(500); R['external link hover'] = (await log(B)).length + ' site reqs; links=' + JSON.stringify(await pg.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map(l => l.href))); await ctx.close(); }
console.log(JSON.stringify(R, null, 1)); fs.writeFileSync(`/home/user/arms/L2/probes/out/pf2-${mode}.json`, JSON.stringify(R, null, 1));
await browser.close(); s.stop(); srv.close();
