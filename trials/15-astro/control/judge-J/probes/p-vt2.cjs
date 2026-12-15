const { withPage, clearLogs, logs, sleep, BASE } = require('./lib.cjs');
async function run(name, fn) { const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
(async () => {
  await run('J18 inline script rerun A->B->A x2 + back', async (page) => {
    await page.goto(BASE + '/vt/sa'); const c = [await page.evaluate(() => window.cnt)];
    for (let i = 0; i < 2; i++) {
      await page.click('#tosb'); await sleep(700); await page.click('#tosa'); await sleep(700); c.push(await page.evaluate(() => window.cnt));
    }
    await page.goBack(); await sleep(700); await page.goBack(); await sleep(700); c.push(await page.evaluate(() => [location.pathname, window.cnt]));
    return c;
  });
  await run('J23 script types direct', async (page) => {
    await page.goto(BASE + '/vt/sa'); return await page.evaluate(() => window.ran);
  });
  await run('J23 script types via router', async (page) => {
    await page.goto(BASE + '/vt/sb'); await page.click('#tosa'); await sleep(1000); return await page.evaluate(() => window.ran);
  });
  await run('J29 order direct', async (page) => {
    await page.goto(BASE + '/vt/so'); await sleep(1500); return await page.evaluate(() => window.order);
  });
  await run('J29 order via router', async (page) => {
    await page.goto(BASE + '/vt/sb'); await page.click('#toso'); await sleep(2500); return await page.evaluate(() => window.order);
  });
  await run('J46 head script element identity', async (page) => {
    await page.goto(BASE + '/vt/hs1');
    await page.evaluate(() => { const s = document.querySelector('head script[src*="n=head"]'); s.dataset.mark = 'old'; window.oldEl = s; });
    await page.click('#tohs2'); await sleep(1000);
    return await page.evaluate(() => { const s = document.querySelector('head script[src*="n=head"]'); return { count: document.querySelectorAll('script[src*="n=head"]').length, mark: s?.dataset.mark ?? null, same: s === window.oldEl, order: window.order }; });
  });
  await run('J47 persisted scroll', async (page) => {
    await page.goto(BASE + '/vt/ps1'); await page.evaluate(() => { document.getElementById('box').scrollTop = 300; });
    const before = await page.evaluate(() => document.getElementById('box').scrollTop);
    await page.click('#tops2'); await sleep(1000);
    return { before, after: await page.evaluate(() => document.getElementById('box').scrollTop), url: page.url() };
  });
  await run('J22 navigate() inside page-load loops', async (page) => {
    await page.goto(BASE + '/vt/loop'); await sleep(8000); return await page.evaluate(() => [window.loops, location.pathname]);
  });
  await run('J24 skipTransition in before-swap', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a');
    await page.evaluate(() => { window.unh = []; window.addEventListener('unhandledrejection', (e) => window.unh.push(String(e.reason))); document.addEventListener('astro:before-swap', (e) => e.viewTransition.skipTransition()); });
    await page.click('#tob'); await sleep(1500);
    return { url: page.url(), h: await page.textContent('#h'), unh: await page.evaluate(() => window.unh), errors };
  });
  await run('J24 ctrl no skip', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a');
    await page.evaluate(() => { window.unh = []; window.addEventListener('unhandledrejection', (e) => window.unh.push(String(e.reason))); });
    await page.click('#tob'); await sleep(1500);
    return { url: page.url(), unh: await page.evaluate(() => window.unh), errors };
  });
})();
