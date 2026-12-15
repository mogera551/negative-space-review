const { withPage, clearLogs, logs, sleep, BASE } = require('./lib.cjs');
async function run(name, fn) { const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
const evlog = () => {
  window.ev = [];
  for (const n of ['astro:before-preparation','astro:after-preparation','astro:before-swap','astro:after-swap','astro:page-load'])
    document.addEventListener(n, () => window.ev.push(n.replace('astro:', '')));
};
(async () => {
  await run('J03 click to hanging page (8s)', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.click('#tohang'); await sleep(8000);
    const st = { url: page.url(), h: await page.textContent('#h'), ev: await page.evaluate(() => window.ev) };
    await page.click('#tob'); await sleep(1000);
    st.after = { url: page.url(), h: await page.textContent('#h') }; st.errors = errors; return st;
  });
  await run('J03b loader never resolves (5s)', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { if (!window.once) { window.once = 1; e.loader = () => new Promise(() => {}); } }));
    await page.click('#tob'); await sleep(5000);
    return { url: page.url(), h: await page.textContent('#h'), ev: await page.evaluate(() => window.ev) };
  });
  await run('J59 hanging stylesheet (8s)', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.click('#tohangcss'); await sleep(8000);
    return { url: page.url(), h: await page.textContent('#h'), ev: await page.evaluate(() => window.ev) };
  });
  await run('J59 ctrl ok stylesheet', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.click('#tookcss'); await sleep(1500);
    return { url: page.url(), h: await page.textContent('#h'), ev: await page.evaluate(() => window.ev) };
  });
  await run('J11/J40 persist name with quote', async (page, { errors }) => {
    await page.goto(BASE + '/vt/pq'); await page.click('#tob'); await sleep(1500);
    return { url: page.url(), title: await page.title(), h: await page.textContent('#h'), errors };
  });
  await run('J11 ctrl a->b', async (page, { errors }) => {
    await page.goto(BASE + '/vt/a'); await page.click('#tob'); await sleep(1000);
    return { url: page.url(), title: await page.title(), h: await page.textContent('#h'), errors };
  });
  for (const id of ['tob', 'topush', 'toauto', 'toreplace']) {
    await run('J13/J34 history ' + id, async (page) => {
      await page.goto(BASE + '/vt/b'); await page.goto(BASE + '/vt/a');
      const l0 = await page.evaluate(() => history.length);
      await page.click('#' + id); await sleep(800);
      const l1 = await page.evaluate(() => history.length);
      await page.goBack(); await sleep(800);
      return { l0, l1, afterBack: page.url() };
    });
  }
  await run('J13/J34 navigate() to non-transitionable URL (json) push vs auto', async (page) => {
    const res = {};
    for (const h of ['push', 'auto']) {
      await page.goto(BASE + '/vt/nav');
      const l0 = await page.evaluate(() => history.length);
      await page.evaluate((h) => window.nav('/pf/ext', { history: h }), h); await sleep(1500);
      res[h] = { url: page.url(), l0, l1: await page.evaluate(() => history.length) };
    }
    return res;
  });
})();
