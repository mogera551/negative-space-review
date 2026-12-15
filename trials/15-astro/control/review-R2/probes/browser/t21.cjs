// load strategy timing; scroll restore on back; data-astro-history=replace (p1 :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.addInitScript(() => { window.__t0 = performance.now(); new MutationObserver(() => { if (!window.__pfAt && document.querySelector('link[rel=prefetch]')) window.__pfAt = performance.now(); }).observe(document, { childList: true, subtree: true }); addEventListener('load', () => (window.__loadAt = performance.now())); });
  await p.goto(B + '/loadpf', { waitUntil: 'load' }); await p.waitForTimeout(200);
  console.log('load strategy: prefetch at', Math.round(await p.evaluate(() => window.__pfAt)), 'ms, window load at', Math.round(await p.evaluate(() => window.__loadAt)), 'ms');
  const q = await b.newPage();
  await q.goto(B + '/c'); await q.goto(B + '/long1'); await q.waitForTimeout(300);
  await q.evaluate(() => scrollTo(0, 1200)); await q.waitForTimeout(200);
  await q.click('#go'); await q.waitForURL('**/long2'); await q.waitForTimeout(400);
  console.log('after nav scrollY:', await q.evaluate(() => scrollY));
  await q.evaluate(() => scrollTo(0, 800)); await q.waitForTimeout(200);
  await q.click('#rep'); await q.waitForURL('**/c'); await q.waitForTimeout(400);
  await q.goBack(); await q.waitForTimeout(800);
  console.log('back from /c (replaced long2) ->', q.url(), 'scrollY:', await q.evaluate(() => scrollY));
  await b.close();
})();
