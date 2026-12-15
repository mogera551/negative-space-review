// href="#", SVG <a> without href, GET form with file input (p1 :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  const reqs = []; p.on('request', (r) => { if (r.url().includes('/edge') && r.resourceType() === 'fetch') reqs.push(r.method() + ' ' + r.url()); });
  const setup = () => p.evaluate(() => { window.__evs = []; window.__m = 1; for (const n of ['astro:before-preparation', 'astro:page-load']) document.addEventListener(n, () => window.__evs.push(n)); });
  for (const id of ['#hashonly', '#svgnohref']) {
    await p.goto(B + '/edge'); await p.waitForTimeout(300); await setup(); reqs.length = 0;
    await p.click(id); await p.waitForTimeout(600);
    console.log(id, 'url:', p.url(), 'events:', await p.evaluate(() => window.__evs), 'router fetches:', reqs);
  }
  await p.goto(B + '/edge'); await p.waitForTimeout(300);
  require('fs').writeFileSync('/tmp/upload-me.txt', 'hello');
  await p.setInputFiles('#up', '/tmp/upload-me.txt');
  await p.click('#bfile'); await p.waitForTimeout(600);
  console.log('GET form with file, router:', p.url());
  const p2 = await b.newPage(); await p2.setContent('<form action="http://127.0.0.1:4321/echo" method="get"><input type="file" name="up" id="up"><input name="q" value="1"><button id="b">go</button></form>');
  await p2.setInputFiles('#up', '/tmp/upload-me.txt'); await p2.click('#b'); await p2.waitForTimeout(600);
  console.log('GET form with file, native :', p2.url());
  await b.close();
})();
