// change e.to in before-preparation, then the navigation falls back to a full page load (preventDefault) (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { e.to = new URL('/d', location.href); e.preventDefault(); }));
  await p.click('#tob'); await p.waitForTimeout(1000);
  console.log('to=/d + preventDefault -> landed on', p.url());
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { e.to = new URL('/plain-target', location.href); }));
  await p.click('#tob'); await p.waitForTimeout(1000);
  console.log('to=/plain-target (no ClientRouter) -> landed on', p.url());
  await b.close();
})();
