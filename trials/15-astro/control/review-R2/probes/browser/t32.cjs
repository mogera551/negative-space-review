// inline scripts with other valid JavaScript MIME types after ClientRouter navigation (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/mime'); await p.waitForTimeout(300);
  console.log('direct load ran:', await p.evaluate(() => window.__mime));
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  await p.evaluate(() => { const a = document.createElement('a'); a.href = '/mime'; a.id = 'm'; a.textContent = 'm'; document.body.append(a); });
  await p.click('#m'); await p.waitForTimeout(600);
  console.log('after router nav ran:', await p.evaluate(() => window.__mime));
  await b.close();
})();
