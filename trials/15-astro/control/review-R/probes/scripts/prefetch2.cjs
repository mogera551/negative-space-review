// prefetch(): duplicate URLs in different spellings; data saver fallback to tap
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const pf = (p) => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));
(async () => {
  const b = await chromium.launch();
  let p = await (await b.newContext()).newPage();
  await p.goto(BASE + '/pf/prog'); await p.waitForFunction(() => window.__prefetch);
  await p.evaluate(() => { __prefetch('/vt/a'); __prefetch(location.origin + '/vt/a'); __prefetch('/vt/a/'.slice(0, -1)); __prefetch('./../vt/a'); });
  console.log('dedupe', JSON.stringify(await pf(p)));
  for (const saveData of [false, true]) {
    const ctx = await b.newContext(); p = await ctx.newPage();
    if (saveData) await p.addInitScript(() => { Object.defineProperty(navigator, 'connection', { get: () => ({ saveData: true, effectiveType: '4g' }) }); });
    await p.goto(BASE + '/pf/prog'); await p.waitForFunction(() => window.__prefetch); await p.waitForTimeout(600);
    const afterLoad = await pf(p);
    await p.hover('#hov'); await p.waitForTimeout(300);
    const afterHover = await pf(p);
    await p.dispatchEvent('#hov', 'mousedown'); await p.waitForTimeout(100);
    const afterDown = await pf(p);
    await p.evaluate(() => __prefetch('/vt/echo?prog=1'));
    const afterProg = await pf(p);
    console.log('saveData', saveData, JSON.stringify({ afterLoad, afterHover, afterDown, afterProg }));
  }
  await b.close();
})();
