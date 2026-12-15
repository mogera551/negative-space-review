// dev server: POST form navigation to a page with client:only -> extra GET from hidden iframe? (p4 astro dev on :47432)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:47432';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const reqs = []; p.on('request', (r) => { if (new URL(r.url()).pathname === '/co') reqs.push(r.method() + ' ' + r.resourceType() + ' frame=' + (r.frame() === p.mainFrame() ? 'main' : 'child')); });
  await p.goto(B + '/form'); await p.waitForTimeout(1500);
  await p.click('#send'); await p.waitForTimeout(4000);
  console.log('requests to /co:', reqs, ' h1:', await p.textContent('h1'));
  await b.close();
})();
