// Simulate a browser without View Transition API (delete document.startViewTransition before scripts run).
// (p1 server on :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.addInitScript(() => { delete Document.prototype.startViewTransition; });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  p.on('console', (m) => { if (m.type() !== 'debug') console.log('  [console]', m.text().slice(0, 300)); });

  console.log('--- F1 fallback="none", unsupported browser: link click and navigate()');
  await p.goto(B + '/fn1'); await p.evaluate(() => (window.__m = 1));
  await p.click('#tofn2'); await p.waitForURL(B + '/fn2'); await p.waitForTimeout(300);
  console.log('  link click: window kept?', await p.evaluate(() => window.__m), '(undefined = full page load)');
  await p.goto(B + '/fn1'); await p.evaluate(() => (window.__m = 1));
  const r = await p.evaluate(async () => { try { await window.__navigate('/fn2'); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
  await p.waitForTimeout(500);
  console.log('  navigate():', r, ' url:', p.url(), ' window kept?', await p.evaluate(() => window.__m).catch(() => 'n/a'));

  console.log('--- A1 fallback animate: computed animation-duration of slide (forward vs back) in simulation');
  await p.goto(B + '/anim'); await p.waitForTimeout(200);
  const d = await p.evaluate(() => {
    const out = {}; const h = document.documentElement;
    for (const dir of ['forward', 'back']) for (const ph of ['old', 'new']) {
      h.setAttribute('data-astro-transition', dir); h.setAttribute('data-astro-transition-fallback', ph);
      const cs = getComputedStyle(document.getElementById('sl'));
      out[dir + '/' + ph] = cs.animationName + ' | ' + cs.animationDuration;
      const cf = getComputedStyle(document.getElementById('fd'));
      out['fade0 ' + dir + '/' + ph] = cf.animationName + ' | ' + cf.animationDuration;
    }
    return out;
  });
  console.log(d);
  await b.close();
})();
