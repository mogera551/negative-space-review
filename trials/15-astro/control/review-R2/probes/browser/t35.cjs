// server island inside a transition:persist container: island requests on navigation (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('console', (m) => { if (/preload/i.test(m.text())) console.log('  [console]', m.text().slice(0, 160)); });
  const reqs = []; p.on('request', (r) => { if (r.url().includes('_server-islands')) reqs.push(r.resourceType()); });
  await p.goto('http://127.0.0.1:4321/pa'); await p.waitForTimeout(800);
  console.log('initial: island requests', reqs.length, 'box:', await p.textContent('#box'));
  reqs.length = 0;
  await p.click('#go'); await p.waitForURL('**/pb'); await p.waitForTimeout(4000);
  console.log('after nav to /pb: island requests', reqs, 'box:', await p.textContent('#box'));
  await b.close();
})();
