const { withPage, sleep, BASE } = require('./lib.cjs');
(async () => {
  for (const q of ['', '?c']) {
    console.log('== J63 fallback comment ' + (q || 'none'), JSON.stringify(await withPage(async (page) => {
      await page.goto(BASE + '/si/comment' + q); await page.waitForSelector('#ok', { timeout: 5000 });
      return await page.evaluate(() => { const w = document.getElementById('wrap'); return [...w.childNodes].map((n) => n.nodeType === 8 ? '<!--' + n.data + '-->' : n.nodeName === 'SCRIPT' ? '<script…>' : (n.outerHTML || n.textContent)).join(''); });
    })));
  }
})();
