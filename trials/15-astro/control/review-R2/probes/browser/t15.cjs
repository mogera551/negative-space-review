// custom loader without newDocument; async custom swap (p1 :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  p.on('console', (m) => { if (m.type() !== 'debug') console.log('  [console]', m.text().slice(0, 200)); });
  console.log('--- L1 loader replaced, newDocument not set');
  await p.goto(B + '/a'); await p.waitForTimeout(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { e.loader = async () => {}; }));
  await p.click('#tob'); await p.waitForTimeout(800);
  console.log('  url:', p.url(), ' h1:', await p.textContent('h1').catch((e) => 'ERR ' + e.message));
  console.log('--- S1 async custom swap');
  await p.goto(B + '/a'); await p.waitForTimeout(300);
  await p.evaluate(() => {
    window.__log = [];
    document.addEventListener('astro:before-swap', (e) => { const def = e.swap; e.swap = async () => { await new Promise((r) => setTimeout(r, 300)); def(); window.__log.push('swapped'); }; });
    document.addEventListener('astro:after-swap', () => window.__log.push('after-swap h1=' + document.querySelector('h1').textContent + ' url=' + location.pathname));
    document.addEventListener('astro:page-load', () => window.__log.push('page-load h1=' + document.querySelector('h1').textContent));
  });
  await p.click('#tob'); await p.waitForTimeout(1200);
  console.log('  log:', await p.evaluate(() => window.__log));
  await b.close();
})();
