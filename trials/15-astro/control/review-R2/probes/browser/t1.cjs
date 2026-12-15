// Usage: node t1.cjs  (p1 server on :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  const prefetchLinks = () => page.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));

  console.log('--- T1 focus prefetch before/after navigation');
  await page.goto(B + '/a'); await sleep(300);
  await page.focus('#toc'); await sleep(300);
  console.log('  on /a after focus #toc:', await prefetchLinks());
  await page.click('#tob'); await page.waitForURL(B + '/b'); await sleep(500);
  await page.focus('#tod'); await sleep(300);
  console.log('  on /b after focus #tod:', await prefetchLinks());
  await page.hover('#toa'); await sleep(300);
  console.log('  on /b after hover #toa:', await prefetchLinks());

  console.log('--- T8 inline script rerun s1 -> s2 -> s1');
  await page.goto(B + '/s1'); await sleep(200);
  console.log('  runs after load:', await page.evaluate(() => window.__s1runs));
  await page.click('#tos2'); await page.waitForURL(B + '/s2'); await sleep(300);
  await page.click('#tos1'); await page.waitForURL(B + '/s1'); await sleep(300);
  console.log('  runs after s1->s2->s1:', await page.evaluate(() => window.__s1runs));

  console.log('--- T2 form target=_blank');
  await page.goto(B + '/forms'); await sleep(200);
  const popupP = ctx.waitForEvent('page', { timeout: 2000 }).catch(() => null);
  await page.click('#b-blank'); await sleep(800);
  const popup = await popupP;
  console.log('  new tab opened:', !!popup, ' current url:', page.url(), ' echo:', await page.textContent('#echo').catch(() => '-'));

  console.log('--- T3 formmethod="GET" (uppercase) on POST form');
  await page.goto(B + '/forms'); await sleep(200);
  await page.click('#b-fm'); await sleep(800);
  console.log('  url:', page.url(), ' echo:', await page.textContent('#echo').catch(() => '-'));
  console.log('  window survived (client nav)?', await page.evaluate(() => typeof window.__marker));

  console.log('--- T4 relative formaction on GET form');
  await page.goto(B + '/forms'); await sleep(200);
  await page.evaluate(() => (window.__marker = 1));
  await page.click('#b-fa'); await sleep(800);
  console.log('  url:', page.url(), ' marker kept (client-side nav)?', await page.evaluate(() => window.__marker));

  console.log('--- T9 formenctype on submitter');
  await page.goto(B + '/forms'); await sleep(200);
  await page.click('#b-enc'); await sleep(800);
  console.log('  echo:', await page.textContent('#echo').catch(() => '-'));

  console.log('--- T5 POST form to JSON endpoint');
  const reqs = [];
  page.on('request', (r) => { if (r.url().includes('/api/count')) reqs.push(r.method() + ' ' + r.url()); });
  await page.goto(B + '/forms'); await sleep(200);
  await page.click('#b-json'); await sleep(1000);
  console.log('  requests:', reqs, ' final url:', page.url());

  await browser.close();
})();
