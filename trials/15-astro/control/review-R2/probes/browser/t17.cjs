// CSP (security.csp) + ClientRouter: inline script of the next page after client navigation (p5/dist on :47124)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/arms/R2/probes/p5/dist';
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; else if (!path.extname(u)) u += '/index.html';
  fs.readFile(path.join(root, u), (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d); });
}).listen(47124);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('console', (m) => { if (/Content Security Policy|Refused/i.test(m.text())) console.log('  [console]', m.text().slice(0, 160)); });
  await p.goto('http://127.0.0.1:47124/x'); await p.waitForTimeout(300);
  console.log('direct /x ran:', await p.evaluate(() => window.__ran));
  await p.click('#go'); await p.waitForURL('**/y'); await p.waitForTimeout(800);
  console.log('after client nav to /y ran:', await p.evaluate(() => window.__ran));
  const p2 = await b.newPage(); await p2.goto('http://127.0.0.1:47124/y'); await p2.waitForTimeout(300);
  console.log('control direct /y ran:', await p2.evaluate(() => window.__ran));
  await b.close(); srv.close();
})();
