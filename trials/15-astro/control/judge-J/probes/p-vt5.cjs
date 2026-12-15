const { withPage, sleep, BASE } = require('./lib.cjs');
async function run(name, fn) { const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
(async () => {
  for (const noapi of [true, false]) {
    await run(`J48 fallback=none, VT API ${noapi ? 'removed' : 'present'}: link click`, async (page) => {
      if (noapi) await page.addInitScript(() => { delete Document.prototype.startViewTransition; });
      await page.goto(BASE + '/vt/fn1'); await page.evaluate(() => (window.marker = 1));
      await page.click('#tofn2'); await sleep(1000);
      return { url: page.url(), routerKeptWindow: await page.evaluate(() => window.marker === 1) };
    });
    await run(`J48 fallback=none, VT API ${noapi ? 'removed' : 'present'}: navigate()`, async (page, { errors }) => {
      if (noapi) await page.addInitScript(() => { delete Document.prototype.startViewTransition; });
      await page.goto(BASE + '/vt/fn1'); await page.waitForFunction(() => window.nav);
      const r = await page.evaluate(async () => { try { await window.nav('/vt/fn2'); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
      await sleep(1000);
      return { r, url: page.url(), errors };
    });
  }
})();
