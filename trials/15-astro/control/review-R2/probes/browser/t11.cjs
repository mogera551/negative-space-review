// island POST path with big props; prefetch fallback on data-saver (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  const m = []; p.on('request', (r) => { if (r.url().includes('_server-islands')) m.push(r.method()); });
  await p.goto('http://127.0.0.1:4321/island-post'); await p.waitForTimeout(800);
  console.log('island POST:', m, (await p.innerHTML('#w')).replace(/<script>async function[\s\S]*?<\/script>/, '').slice(0, 80));
  const ctx2 = await b.newContext();
  await ctx2.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true, effectiveType: '4g' }) }); });
  const q = await ctx2.newPage();
  const links = () => q.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));
  await q.goto('http://127.0.0.1:4321/pf-slow'); await q.waitForTimeout(800);
  console.log('saveData: after load (viewport link visible):', await links());
  await q.hover('#hov'); await q.waitForTimeout(300);
  console.log('saveData: after hover:', await links());
  await q.dispatchEvent('#hov', 'mousedown'); await q.waitForTimeout(200);
  console.log('saveData: after mousedown:', await links());
  console.log('programmatic prefetch with saveData:', await q.evaluate(async () => { const { prefetch } = await import('/_astro/' + 'x').catch(() => ({})); return typeof prefetch; }));
  await b.close();
})();
