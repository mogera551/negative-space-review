// Does ClientRouter navigation reuse a <link rel=prefetch> response? count server hits (p1 :4321, no cache headers)
const { chromium } = require('playwright');
const hits = () => fetch('http://127.0.0.1:4321/api/hits').then((r) => r.json());
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  const h0 = await hits();
  await p.hover('#totarget'); await p.waitForTimeout(800);
  const h1 = await hits();
  await p.click('#totarget'); await p.waitForURL('**/target'); await p.waitForTimeout(500);
  const h2 = await hits();
  console.log('server hits: before', h0, 'after hover', h1, 'after router click', h2);
  // control: native navigation (no router) after prefetch
  const p2 = await b.newPage(); await p2.goto('http://127.0.0.1:4321/a'); await p2.waitForTimeout(300);
  await p2.hover('#totarget'); await p2.waitForTimeout(800); const h3 = await hits();
  await p2.evaluate(() => { location.href = '/target'; }); await p2.waitForURL('**/target'); await p2.waitForTimeout(300);
  console.log('control native nav: after hover', h3, 'after location.href', await hits());
  await b.close();
})();
