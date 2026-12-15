// prefers-reduced-motion with native and simulated (fallback animate) transitions: does navigation complete? (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const sim of [false, true]) {
    const ctx = await b.newContext({ reducedMotion: 'reduce' });
    if (sim) await ctx.addInitScript(() => { delete Document.prototype.startViewTransition; });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
    await p.goto('http://127.0.0.1:4321/sw1'); await p.waitForTimeout(300);
    const t0 = Date.now();
    await p.evaluate(() => new Promise((r) => { document.addEventListener('astro:page-load', r, { once: true }); document.getElementById('tosw2').click(); }));
    console.log(sim ? 'simulated' : 'native', 'reduced-motion: page-load after', Date.now() - t0, 'ms; url', p.url(), '; anims running:', await p.evaluate(() => document.getAnimations().length));
    await ctx.close();
  }
  await b.close();
})();
