// fallback="none" in a browser without View Transition API (simulated by removing document.startViewTransition)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch();
  for (const removeVT of [true, false]) {
    const ctx = await b.newContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('  pageerror:', String(e).split('\n')[0]));
    if (removeVT) await p.addInitScript(() => { delete Document.prototype.startViewTransition; });
    await p.goto(BASE + '/vt/n1');
    console.log(`[removeVT=${removeVT}] supports`, await p.evaluate(() => !!document.startViewTransition));
    await p.evaluate(() => { window.__marker = 'same-document'; });
    await p.click('#nav'); await p.waitForTimeout(800);
    console.log(' after navigate(): url', new URL(p.url()).pathname, 'h1', await p.evaluate(() => document.querySelector('#page')?.textContent ?? '(none)'), 'marker', await p.evaluate(() => window.__marker ?? '(full load)'));
    await p.goBack(); await p.waitForTimeout(800);
    console.log(' after back:       url', new URL(p.url()).pathname, 'h1', await p.evaluate(() => document.querySelector('#page')?.textContent ?? '(none)'), 'marker', await p.evaluate(() => window.__marker ?? '(full load)'));
    // control: link click
    await p.goto(BASE + '/vt/n1'); await p.evaluate(() => { window.__marker = 'same-document'; });
    await p.click('#link'); await p.waitForTimeout(800);
    console.log(' link click:       url', new URL(p.url()).pathname, 'h1', await p.evaluate(() => document.querySelector('#page')?.textContent ?? '(none)'), 'marker', await p.evaluate(() => window.__marker ?? '(full load)'));
    await ctx.close();
  }
  await b.close();
})();
