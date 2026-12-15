// clientPrerender + ClientRouter: speculation rules added by prefetch() after a client-side navigation (p7/dist on :47127)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/arms/R2/probes/p7/dist';
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; else if (!path.extname(u)) u += '/index.html';
  fs.readFile(path.join(root, u), (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d); });
}).listen(47127);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const rules = () => p.evaluate(() => [...document.querySelectorAll('script[type=speculationrules]')].map((s) => JSON.parse(s.textContent).prerender[0].urls.join(',')));
  await p.goto('http://127.0.0.1:47127/a'); await p.waitForTimeout(300);
  await p.evaluate(() => window.__prefetch('/c'));
  console.log('on /a after prefetch(/c):', await rules());
  await p.click('#go'); await p.waitForURL('**/b'); await p.waitForTimeout(500);
  console.log('on /b after client nav:', await rules());
  await p.evaluate(() => window.__prefetch('/c'));
  console.log('on /b after prefetch(/c) again:', await rules());
  await b.close(); srv.close();
})();
