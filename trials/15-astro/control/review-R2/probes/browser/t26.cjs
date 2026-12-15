// p3 (CSP + clientPrerender): is a link to another site speculatively fetched? 127.0.0.1:47125 (page) vs localhost:47126 (other site)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/arms/R2/probes/p3/dist'; const other = [];
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; else if (!path.extname(u)) u += '/index.html';
  fs.readFile(path.join(root, u), (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d); });
}).listen(47125);
const srv2 = http.createServer((q, s) => { other.push(q.url + ' purpose=' + (q.headers['sec-purpose'] || '-')); s.writeHead(200, { 'content-type': 'text/html' }); s.end('<p>ext</p>'); }).listen(47126);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:47125/'); await p.waitForTimeout(500);
  await p.hover('#xsite'); await p.waitForTimeout(1500);
  console.log('requests at other site after hover:', other);
  await b.close(); srv.close(); srv2.close();
})();
