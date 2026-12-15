// Server islands: Astro.url inside an island, island that throws, large props (POST)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const reqs = []; p.on('response', (r) => { if (r.url().includes('_server-islands')) reqs.push([r.request().method(), r.status(), r.url().split('?')[0]]); });
  await p.goto(BASE + '/si/misc'); await p.waitForTimeout(2500);
  for (const id of ['w1', 'w2', 'w3']) console.log(id, (await p.innerText('#' + id)).slice(0, 300));
  console.log('requests', JSON.stringify(reqs));
  await b.close();
})();
