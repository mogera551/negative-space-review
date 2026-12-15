// p2: prefetch:true + ClientRouter. Serves p2/dist with a tiny static server on :47123.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/arms/R2/probes/p2/dist';
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; else if (!path.extname(u)) u += '/index.html';
  const f = path.join(root, u);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d); });
}).listen(47123);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const links = () => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));
  await p.goto('http://127.0.0.1:47123/'); await p.waitForTimeout(300);
  await p.hover('#plain'); await p.waitForTimeout(300);
  console.log('after hover plain (no attribute):', await links());
  await p.hover('#attr'); await p.waitForTimeout(300);
  console.log('after hover attr:', await links());
  console.log('--- dedupe of same URL written differently via prefetch()');
  await p.evaluate(() => { window.__prefetch('/z'); window.__prefetch('http://127.0.0.1:47123/z'); window.__prefetch('/z?'); window.__prefetch('./z'); });
  await p.waitForTimeout(200);
  console.log('links:', await links());
  await b.close(); srv.close();
})();
