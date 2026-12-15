// Which inline script types run after a ClientRouter navigation (vs direct load)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const get = () => p.evaluate(() => ({ appjs: !!window.__appjs, textjs: !!window.__textjs, notype: !!window.__notype }));
  await p.goto(BASE + '/vt/t2'); console.log('direct load', JSON.stringify(await get()));
  await p.goto(BASE + '/vt/t1'); await p.click('#tot2'); await p.waitForTimeout(800);
  console.log('via router ', JSON.stringify(await get()), new URL(p.url()).pathname);
  await b.close();
})();
