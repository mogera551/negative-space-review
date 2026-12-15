// a replaced loader that throws (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { const orig = e.loader; e.loader = async () => { await orig(); throw new Error('my loader failed'); }; }));
  await p.click('#tob'); await p.waitForTimeout(800);
  console.log('url:', p.url(), ' h1:', await p.textContent('h1'));
  await b.close();
})();
