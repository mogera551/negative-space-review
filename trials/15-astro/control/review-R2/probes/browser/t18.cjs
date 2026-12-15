// server island request redirected by middleware (auth-like) -> what gets inserted? (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/mw-page'); await p.waitForTimeout(1000);
  console.log('#w:', (await p.innerHTML('#w')).replace(/<script[^>]*>async function[\s\S]*?<\/script>/, '[replacer]').slice(0, 1500));
  console.log('h1 count:', await p.locator('h1').count(), ' meta in body:', await p.evaluate(() => document.body.querySelectorAll('meta,title,link').length));
  await b.close();
})();
