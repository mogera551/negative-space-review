// Usage: node t2.cjs  (p1 server on :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  page.on('console', (m) => { if (m.type() !== 'debug') console.log('  [console]', m.text().slice(0, 200)); });

  console.log('--- I1 server island fallback with HTML comment');
  await page.goto(B + '/island-fallback'); await sleep(800);
  console.log('  wrap :', await page.innerHTML('#wrap'));
  console.log('  wrap2:', await page.innerHTML('#wrap2'));

  console.log('--- T6 navigate(href, {formData}) without sourceElement');
  await page.goto(B + '/nav'); await sleep(300);
  const r6 = await page.evaluate(async () => {
    const fd = new FormData(); fd.set('k', 'v');
    try { await window.__navigate('/echo', { formData: fd }); return 'resolved ' + location.href; } catch (e) { return 'rejected: ' + e.message; }
  });
  await sleep(500);
  console.log('  result:', r6, ' url:', page.url(), ' echo:', await page.textContent('#echo').catch(() => '-'));

  console.log('--- T6b navigate formData with sourceElement = a <button> outside form');
  await page.goto(B + '/nav'); await sleep(300);
  const r6b = await page.evaluate(async () => {
    const fd = new FormData(); fd.set('k', 'v'); const b = document.createElement('button'); document.body.append(b);
    try { await window.__navigate('/echo', { formData: fd, sourceElement: b }); return 'resolved ' + location.href; } catch (e) { return 'rejected: ' + e.message; }
  });
  await sleep(500);
  console.log('  result:', r6b, ' url:', page.url());

  console.log('--- T7 navigate state option');
  await page.goto(B + '/nav'); await sleep(300);
  await page.evaluate(() => window.__navigate('/c', { state: 'hello' })); await sleep(500);
  console.log('  history.state:', JSON.stringify(await page.evaluate(() => history.state)));
  console.log('  navigation.currentEntry.getState():', JSON.stringify(await page.evaluate(() => navigation.currentEntry.getState())));
  await page.goto(B + '/nav'); await sleep(300);
  await page.evaluate(() => window.__navigate('/c', { state: { index: 99, user: 'u' } })); await sleep(500);
  console.log('  state {index:99,user}:', JSON.stringify(await page.evaluate(() => history.state)));

  console.log('--- T10 before-swap direction is "readonly"?, preventDefault no-op');
  await page.goto(B + '/a'); await sleep(300);
  await page.evaluate(() => document.addEventListener('astro:before-swap', (e) => { try { e.direction = 'custom'; } catch (x) { window.__err = x.message; } window.__dir = e.direction; window.__attr = document.documentElement.getAttribute('data-astro-transition'); e.preventDefault(); }));
  await page.click('#tob'); await sleep(600);
  console.log('  after write e.direction=', await page.evaluate(() => window.__dir), ' err=', await page.evaluate(() => window.__err), ' url=', page.url());

  console.log('--- P2 island link prefetch: direct load vs after client nav');
  await page.goto(B + '/il'); await sleep(800);
  await page.hover('#islink'); await sleep(300);
  console.log('  direct /il prefetch:', await page.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href'))));
  const p2 = await ctx.newPage();
  await p2.goto(B + '/a2'); await sleep(300);
  await p2.click('#toil'); await p2.waitForURL(B + '/il'); await sleep(1000);
  await p2.hover('#islink'); await sleep(300);
  console.log('  /a2 -> /il prefetch:', await p2.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href'))));

  console.log('--- controls: forms on page without ClientRouter, lowercase formmethod, absolute formaction');
  const pc = await ctx.newPage();
  await pc.goto(B + '/forms-plain'); await sleep(200);
  const popP = ctx.waitForEvent('page', { timeout: 2000 }).catch(() => null);
  await pc.click('#b-blank'); const pop = await popP; console.log('  no-router target=_blank opened new tab:', !!pop);
  await pc.goto(B + '/forms-plain'); await pc.click('#b-fm'); await sleep(500); console.log('  no-router formmethod=GET:', await pc.textContent('#echo'));
  await pc.goto(B + '/forms2'); await sleep(200); await pc.click('#b-fm'); await sleep(500); console.log('  router formmethod=get:', await pc.textContent('#echo'));
  await pc.goto(B + '/forms2'); await sleep(200); await pc.evaluate(() => (window.__m = 1)); await pc.click('#b-fa'); await sleep(500); console.log('  router absolute formaction: url', pc.url(), 'marker', await pc.evaluate(() => window.__m));
  await browser.close();
})();
