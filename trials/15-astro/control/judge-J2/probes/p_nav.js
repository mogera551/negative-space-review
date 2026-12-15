// K-02 K-07 K-08 K-11 K-16 K-17 K-33 K-34 K-40 K-41 K-45
const { setup, hits, sleep, BASE } = require('./lib');
const EVTS = `['astro:before-preparation','astro:after-preparation','astro:before-swap','astro:after-swap','astro:page-load'].forEach(n=>document.addEventListener(n,()=>{(window.__ev ||= []).push(n.replace('astro:',''));}));`;
async function run(name, path, fn, opts) {
  const s = await setup(opts);
  try { await s.page.goto(BASE + path); await s.page.evaluate(() => { window.__marker = 1; }); await s.page.evaluate(EVTS); await fn(s); } catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  const st = await s.page.evaluate(() => ({ url: location.pathname + location.search + location.hash, h: document.querySelector('#h')?.textContent, title: document.title, marker: window.__marker ?? null, ev: window.__ev })).catch(e => ({ err: e.message }));
  console.log('=== ' + name); console.log(JSON.stringify(st)); console.log(s.log.join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-02 fallback=none, no VT API, navigate()', '/nonea', async ({ page, log }) => {
    log.push('supports=' + await page.evaluate(() => !!document.startViewTransition));
    log.push(await page.evaluate(async () => { try { await window.nav('/b'); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } }));
    await sleep(800);
  }, { init: 'delete Document.prototype.startViewTransition;' });
  await run('K-02 control: link click under same conditions', '/nonea', async ({ page }) => { await page.click('#tob'); await sleep(800); }, { init: 'delete Document.prototype.startViewTransition;' });
  await run('K-07 click href="#"', '/a', async ({ page }) => { await page.evaluate(() => { document.querySelector('#h').dataset.x = 'old'; }); await page.click('#hash'); await sleep(800); const x = await page.evaluate(() => document.querySelector('#h').dataset.x ?? 'replaced'); console.log('h dataset after: ' + x); });
  await run('K-08 click svg <a> without href', '/a', async ({ page }) => { await page.evaluate(() => { document.querySelector('#h').dataset.x = 'old'; }); await page.click('#svga rect'); await sleep(800); console.log('h dataset after: ' + await page.evaluate(() => document.querySelector('#h').dataset.x ?? 'replaced')); });
  await run('K-11 navigate state', '/forms', async ({ page }) => {
    await page.evaluate(async () => { await window.nav('/b', { state: 'hello' }); });
    await sleep(500);
    console.log('history.state=' + await page.evaluate(() => JSON.stringify(history.state)) + ' getState=' + await page.evaluate(() => typeof history.getState) + ' nav.getState=' + await page.evaluate(() => JSON.stringify(navigation.currentEntry.getState())));
  });
  await run('K-11b navigate state with index key', '/forms', async ({ page }) => {
    await page.evaluate(async () => { await window.nav('/b', { state: { index: 99, foo: 1 } }); });
    await sleep(500); console.log('history.state=' + await page.evaluate(() => JSON.stringify(history.state)));
  });
  await run('K-16 before-swap direction write', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-swap', e => { try { e.direction = 'custom'; e.from = new URL('http://x/'); window.__dir = e.direction + ' from=' + e.from.href + ' attr=' + document.documentElement.getAttribute('data-astro-transition'); } catch (er) { window.__dir = 'threw ' + er.message; } }));
    await page.click('#tob'); await sleep(800); console.log('dir: ' + await page.evaluate(() => window.__dir));
  });
  await run('K-17 same-page hash link', '/a', async ({ page }) => { await page.click('#hashx'); await sleep(800); });
  await run('K-33 loader replaced without newDocument', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { e.loader = async () => {}; }));
    await page.click('#tob'); await sleep(800);
  });
  await run('K-33b loader throws', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { e.loader = async () => { throw new Error('loader boom'); }; }));
    await page.click('#tob'); await sleep(800);
  });
  await run('K-34 async swap', '/a', async ({ page }) => {
    await page.evaluate(() => {
      document.addEventListener('astro:before-swap', e => { const orig = e.swap; e.swap = async () => { await new Promise(r => setTimeout(r, 300)); orig(); (window.__seen ||= []).push('swapped:' + document.querySelector('#h').textContent); }; });
      document.addEventListener('astro:after-swap', () => (window.__seen ||= []).push('after-swap sees ' + document.querySelector('#h').textContent));
      document.addEventListener('astro:page-load', () => (window.__seen ||= []).push('page-load sees ' + document.querySelector('#h').textContent));
    });
    await page.click('#tob'); await sleep(1200); console.log('seen: ' + JSON.stringify(await page.evaluate(() => window.__seen)));
  });
  await run('K-40 link to page without ClientRouter', '/a', async ({ page }) => { await hits(true); await page.click('#toplain'); await sleep(1000); console.log('server hits: ' + JSON.stringify(await hits())); });
  await run('K-40 control: data-astro-reload-free plain->plain? (direct goto count)', '/a', async ({ page }) => { await hits(true); await page.goto(BASE + '/plain'); await sleep(500); console.log('server hits: ' + JSON.stringify(await hits())); });
  await run('K-41 foreign pushState then traverse', '/a', async ({ page }) => {
    await page.click('#tob'); await sleep(600);
    await page.evaluate(() => history.pushState({ modal: true }, '', '/b?modal=1'));
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => (window.__nav ||= []).push(e.navigationType + ':' + e.direction + ' -> ' + e.to.pathname + e.to.search)));
    await page.goBack(); await sleep(600);   // to /b (router entry)
    await page.goForward(); await sleep(600); // to /b?modal=1 (foreign)
    await page.click('#toc'); await sleep(600); // push -> index NaN
    console.log('state after push: ' + await page.evaluate(() => JSON.stringify(history.state)));
    await page.goBack(); await sleep(600);
    await page.goForward(); await sleep(600);
    console.log('navs: ' + JSON.stringify(await page.evaluate(() => window.__nav)));
  });
  await run('K-41 control no foreign pushState', '/a', async ({ page }) => {
    await page.click('#tob'); await sleep(600);
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => (window.__nav ||= []).push(e.navigationType + ':' + e.direction + ' -> ' + e.to.pathname + e.to.search)));
    await page.click('#toc'); await sleep(600);
    await page.goBack(); await sleep(600);
    await page.goForward(); await sleep(600);
    console.log('navs: ' + JSON.stringify(await page.evaluate(() => window.__nav)));
  });
  await run('K-45a to changed + preventDefault', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { e.to = new URL('/d', location.href); e.preventDefault(); }));
    await page.click('#tob'); await sleep(1000);
  });
  await run('K-45b to changed to page without ClientRouter', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { e.to = new URL('/plain', location.href); }));
    await page.click('#tob'); await sleep(1000);
  });
  await run('K-45c control to changed to ClientRouter page', '/a', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { e.to = new URL('/d', location.href); }));
    await page.click('#tob'); await sleep(1000);
  });
})();
