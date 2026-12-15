// p3 (CSP + clientPrerender + prefetchAll + defaultStrategy tap): does hovering the data-astro-prefetch="false" link trigger a speculative request?
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/arms/R2/probes/p3/dist'; const log = [];
const srv = http.createServer((q, s) => {
  log.push(q.url + ' purpose=' + (q.headers['sec-purpose'] || q.headers['purpose'] || '-'));
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; else if (!path.extname(u)) u += '/index.html';
  fs.readFile(path.join(root, u), (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d); });
}).listen(47125);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:47125/'); await p.waitForTimeout(500);
  log.length = 0;
  await p.hover('a[href="/x"]'); await p.waitForTimeout(1500);
  console.log('after hovering opted-out /x:', log);
  await b.close(); srv.close();
})();
