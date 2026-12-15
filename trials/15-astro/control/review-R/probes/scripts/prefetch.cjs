// Prefetch probes with ClientRouter (prefetchAll default from ClientRouter, prefetch: true in config)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const pf = (p) => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));
(async () => {
  const b = await chromium.launch();
  for (const viaRouter of [false, true]) {
    const p = await (await b.newContext()).newPage();
    if (viaRouter) { await p.goto(BASE + '/pf/a'); await p.click('#tob'); await p.waitForTimeout(800); }
    else { await p.goto(BASE + '/pf/b'); }
    await p.waitForTimeout(300);
    const base = await pf(p);
    // keyboard focus (hover strategy covers focus)
    await p.focus('#focusB'); await p.waitForTimeout(300);
    const afterFocus = await pf(p);
    // dynamically added anchor with load strategy
    await p.evaluate(() => { document.getElementById('dyn').innerHTML = '<a href="/vt/echo?dyn=1" data-astro-prefetch="load">dyn</a>'; });
    await p.waitForTimeout(300);
    const afterDyn = await pf(p);
    console.log(viaRouter ? 'B reached via ClientRouter' : 'B loaded directly', JSON.stringify({ base, afterFocus, afterDyn }));
  }
  await b.close();
})();
