// prefetch on an SVG <a> vs HTML <a> (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const links = () => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href')));
  await p.goto('http://127.0.0.1:4321/svgpf'); await p.waitForTimeout(300);
  await p.hover('#svga'); await p.waitForTimeout(300); console.log('after hover svg a:', await links());
  await p.hover('#htmla'); await p.waitForTimeout(300); console.log('after hover html a:', await links());
  await b.close();
})();
