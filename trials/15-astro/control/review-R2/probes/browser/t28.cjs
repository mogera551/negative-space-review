// transition:persist value containing a double quote (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  p.on('console', (m) => { if (m.type() !== 'debug') console.log('  [console]', m.text().slice(0, 250)); });
  await p.goto('http://127.0.0.1:4321/q1'); await p.waitForTimeout(300);
  await p.click('#go'); await p.waitForTimeout(800);
  console.log('url:', p.url(), ' title:', await p.title(), ' h1:', await p.textContent('h1'));
  await b.close();
})();
