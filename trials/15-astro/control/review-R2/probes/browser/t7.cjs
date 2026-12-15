// script execution order after ClientRouter navigation (p1 server on :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(B + '/s3'); await p.waitForTimeout(1200);
  console.log('direct load order:', await p.evaluate(() => window.__order));
  await p.goto(B + '/s4'); await p.waitForTimeout(300);
  let loadAt;
  await p.evaluate(() => document.addEventListener('astro:page-load', () => { window.__atPageLoad = [...(window.__order || [])]; }));
  await p.click('#tos3'); await p.waitForTimeout(1500);
  console.log('after router nav order:', await p.evaluate(() => window.__order), ' at astro:page-load:', await p.evaluate(() => window.__atPageLoad));
  console.log('--- rapid double navigation');
  await p.goto(B + '/b'); await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('toc').click(); document.getElementById('tod').click(); });
  await p.waitForTimeout(1000);
  console.log('url:', p.url(), 'h1:', await p.textContent('h1'), 'title:', await p.title());
  await b.close();
})();
