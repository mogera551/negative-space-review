// Referer seen by a server island after a ClientRouter navigation (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const refs = []; p.on('request', (r) => { if (r.url().includes('_server-islands')) refs.push(r.resourceType() + ' referer=' + (r.headers()['referer'] || '-')); });
  await p.goto('http://127.0.0.1:4321/il2?direct=1'); await p.waitForTimeout(800);
  console.log('direct:', await p.textContent('#u'));
  await p.goto('http://127.0.0.1:4321/a?from=a'); await p.waitForTimeout(300); refs.length = 0;
  await p.evaluate(() => { const a = document.createElement('a'); a.href = '/il2?nav=1'; a.id = 'x'; a.textContent = 'x'; document.body.append(a); });
  await p.click('#x'); await p.waitForURL('**/il2?nav=1'); await p.waitForTimeout(1000);
  console.log('after router nav:', await p.textContent('#u'));
  console.log('island requests:', refs);
  await b.close();
})();
