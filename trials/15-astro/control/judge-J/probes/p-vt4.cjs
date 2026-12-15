const { withPage, sleep, BASE, clearLogs, logs } = require('./lib.cjs');
async function run(name, fn) { const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
const evlog = () => {
  window.ev = []; window.unh = [];
  window.addEventListener('unhandledrejection', (e) => window.unh.push(String(e.reason)));
  window.addEventListener('error', (e) => window.unh.push('error:' + e.message));
  for (const n of ['astro:before-preparation','astro:after-preparation','astro:before-swap','astro:after-swap','astro:page-load'])
    document.addEventListener(n, () => window.ev.push(n.replace('astro:', '')));
};
const st = async (page) => ({ url: page.url(), title: await page.title(), h: await page.textContent('#h').catch(() => null), ev: await page.evaluate(() => window.ev), unh: await page.evaluate(() => window.unh) });
(async () => {
  await run('J44/J26a loader throws', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { if (!window.once) { window.once = 1; e.loader = async () => { throw new Error('loader boom'); }; } }));
    await page.click('#tob'); await sleep(1500); const s1 = await st(page);
    await page.click('#tob'); await sleep(1000); s1.next = { url: page.url(), h: await page.textContent('#h') }; return s1;
  });
  await run('J26b loader does not call original', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { e.loader = async () => {}; }));
    await page.click('#tob'); await sleep(1500); return await st(page);
  });
  await run('J26c swap does nothing', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-swap', (e) => { e.swap = () => {}; }));
    await page.click('#tob'); await sleep(1500); return await st(page);
  });
  await run('J26d swap throws midway', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-swap', (e) => { const nd = e.newDocument; e.swap = () => { document.title = nd.title; throw new Error('swap boom'); }; }));
    await page.click('#tob'); await sleep(1500); return await st(page);
  });
  await run('J26e async swap not awaited', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-swap', (e) => { const orig = e.swap; e.swap = async () => { await new Promise((r) => setTimeout(r, 500)); window.ev.push('async-swap-done'); orig(); }; }));
    await page.click('#tob'); await sleep(1500); return await st(page);
  });
  await run('J52 before-swap readonly props writable?', async (page) => {
    await page.goto(BASE + '/vt/a'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-swap', (e) => {
      const r = {};
      for (const [k, v] of [['direction', 'zzz'], ['from', new URL('http://x/')], ['navigationType', 'zzz'], ['info', 'zzz'], ['sourceElement', null]]) {
        try { e[k] = v; } catch (err) { r[k] = 'threw'; continue; }
        r[k] = String(e[k]) === String(v) ? 'changed' : 'unchanged';
      }
      r.attr = document.documentElement.getAttribute('data-astro-transition');
      window.ro = r;
    }));
    await page.click('#tob'); await sleep(1500); return await page.evaluate(() => window.ro);
  });
  await clearLogs();
  await run('J51/J57 navigate(formData) without sourceElement', async (page) => {
    await page.goto(BASE + '/vt/nav'); await page.evaluate(evlog);
    const r = await page.evaluate(async () => { const fd = new FormData(); fd.set('x', '1'); try { await window.nav('/vt/echo', { formData: fd }); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
    await sleep(1000); return { r, ...(await st(page)) };
  });
  await run('J51 navigate(formData, sourceElement=div)', async (page) => {
    await page.goto(BASE + '/vt/nav'); await page.evaluate(evlog);
    const r = await page.evaluate(async () => { const fd = new FormData(); fd.set('x', '1'); try { await window.nav('/vt/echo', { formData: fd, sourceElement: document.getElementById('d') }); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
    await sleep(1000); return { r, url: page.url() };
  });
  await run('J57 <a> click + before-preparation sets formData', async (page) => {
    await page.goto(BASE + '/vt/nav'); await page.evaluate(evlog);
    await page.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { const fd = new FormData(); fd.set('x', '1'); e.formData = fd; window.fdSet = e.formData === fd; }));
    await page.click('#tob'); await sleep(1500); return { fdSet: await page.evaluate(() => window.fdSet), ...(await st(page)) };
  });
  console.log('server log for echo:', JSON.stringify((await logs()).filter((l) => l.p.startsWith('/vt/echo') || l.p.startsWith('/vt/b')).map((l) => l.m + ' ' + l.p)));
  await run('J57 ctrl navigate(formData, sourceElement=form)', async (page) => {
    await page.goto(BASE + '/vt/form'); await page.evaluate(evlog);
    await page.evaluate(async () => { const { navigate } = await import('/_astro/' + ''); }).catch(() => {});
    return 'see p-vt5';
  });
  await run('J62 navigate with data-astro-reload sourceElement', async (page) => {
    await page.goto(BASE + '/vt/nav'); await page.evaluate(evlog);
    await page.evaluate(() => { const a = document.createElement('a'); a.href = '/vt/b'; a.dataset.astroReload = ''; a.id = 'rl'; document.body.append(a); window.marker = 1; });
    await page.evaluate(() => window.nav('/vt/b', { sourceElement: document.getElementById('rl') })); await sleep(1500);
    return { url: page.url(), markerSurvived: await page.evaluate(() => window.marker === 1), ev: await page.evaluate(() => window.ev) };
  });
  await run('J06 state option', async (page) => {
    await page.goto(BASE + '/vt/nav');
    await page.evaluate(() => window.nav('/vt/b', { state: { foo: 1 } })); await sleep(1000);
    return await page.evaluate(() => ({ historyState: history.state, hasGetState: typeof history.getState, navEntryState: (window.navigation && navigation.currentEntry) ? navigation.currentEntry.getState() ?? null : 'no navigation api' }));
  });
})();
