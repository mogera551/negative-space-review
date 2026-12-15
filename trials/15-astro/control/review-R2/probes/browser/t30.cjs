// first visit: two server islands each call session.set() (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  const sc = []; p.on('response', async (r) => { if (r.url().includes('_server-islands')) sc.push((await r.headerValue('set-cookie')) || '-'); });
  await p.goto('http://127.0.0.1:4321/two-isl'); await p.waitForTimeout(1000);
  console.log('island Set-Cookie headers:', sc.map((x) => x.slice(0, 50)));
  await p.goto('http://127.0.0.1:4321/api/readk');
  console.log('next request reads:', await p.textContent('body'));
  await b.close();
})();
