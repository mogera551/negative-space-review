// lifecycle event order and history/scroll state at after-swap (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/a'); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__ev = []; for (const n of ['astro:before-preparation', 'astro:after-preparation', 'astro:before-swap', 'astro:after-swap', 'astro:page-load']) document.addEventListener(n, () => window.__ev.push(n.replace('astro:', '') + '@' + location.pathname)); });
  await p.click('#tob'); await p.waitForTimeout(800);
  console.log(await p.evaluate(() => window.__ev));
  await b.close();
})();
