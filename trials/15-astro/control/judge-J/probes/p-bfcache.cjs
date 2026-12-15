const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:4321'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'], args: ['--enable-features=BackForwardCache'] });
  const page = await (await browser.newContext()).newPage();
  await page.goto(BASE + '/vt/a');
  await page.evaluate(() => { window.pl = 0; window.ps = []; document.addEventListener('astro:page-load', () => window.pl++); addEventListener('pageshow', (e) => window.ps.push(e.persisted)); });
  await page.click('#toreload'); await sleep(1000);
  const mid = page.url();
  await page.goBack(); await sleep(1500);
  console.log('== J17', JSON.stringify({ mid, url: page.url(), survived: await page.evaluate(() => typeof window.pl !== 'undefined'), pageLoadAfterRestore: await page.evaluate(() => window.pl), pageshowPersisted: await page.evaluate(() => window.ps) }));
  await browser.close();
})();
