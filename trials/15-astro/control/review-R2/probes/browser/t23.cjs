// link from a ClientRouter page to a same-origin page without ClientRouter: how many server renders? (p1 :4321)
const { chromium } = require('playwright');
const hits = () => fetch('http://127.0.0.1:4321/api/plainhits').then((r) => r.json());
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  const h0 = await hits();
  await p.click('#toplain'); await p.waitForURL('**/plain-target'); await p.waitForTimeout(500);
  console.log('server renders of /plain-target for one click:', (await hits()) - h0);
  await b.close();
})();
