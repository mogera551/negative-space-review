// same transition:name used twice on a page (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  p.on('console', (m) => { if (m.type() !== 'debug') console.log('  [console]', m.text().slice(0, 200)); });
  await p.goto('http://127.0.0.1:4321/dup1'); await p.waitForTimeout(300);
  await p.click('#go'); await p.waitForTimeout(800);
  console.log('url:', p.url(), ' h1:', await p.textContent('h1'));
  await b.close();
})();
