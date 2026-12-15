const { withPage, sleep, BASE } = require('./lib.cjs');
async function run(name, fn) { const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
(async () => {
  await run('J47 env check', async (page) => { await page.goto(BASE + '/vt/ps1'); return await page.evaluate(() => ({ ua: navigator.userAgent, moveBefore: typeof Element.prototype.moveBefore })); });
  await run('J47 persisted scroll without moveBefore', async (page) => {
    await page.addInitScript(() => { delete Element.prototype.moveBefore; delete Node.prototype.moveBefore; });
    await page.goto(BASE + '/vt/ps1'); await page.evaluate(() => { document.getElementById('box').scrollTop = 300; });
    const mb = await page.evaluate(() => typeof document.documentElement.moveBefore);
    await page.click('#tops2'); await sleep(1000);
    return { mb, after: await page.evaluate(() => document.getElementById('box').scrollTop) };
  });
  await run('J24 cause: catch ready, then skip', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a');
    await page.evaluate(() => { window.unh = []; window.addEventListener('unhandledrejection', (e) => window.unh.push(String(e.reason))); document.addEventListener('astro:before-swap', (e) => { e.viewTransition.ready.catch(() => {}); e.viewTransition.skipTransition(); }); });
    await page.click('#tob'); await sleep(1500);
    return { url: page.url(), unh: await page.evaluate(() => window.unh), errors };
  });
  await run('J24 cause: catch finished only, then skip', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a');
    await page.evaluate(() => { window.unh = []; window.addEventListener('unhandledrejection', (e) => window.unh.push(String(e.reason))); document.addEventListener('astro:before-swap', (e) => { e.viewTransition.finished.catch(() => {}); e.viewTransition.skipTransition(); }); });
    await page.click('#tob'); await sleep(1500);
    return { url: page.url(), unh: await page.evaluate(() => window.unh) };
  });
})();
