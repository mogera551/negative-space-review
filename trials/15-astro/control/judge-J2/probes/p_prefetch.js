// K-12 K-20 K-35 K-39 K-21
const { setup, hits, sleep, BASE } = require('./lib');
async function run(name, path, fn, opts) {
  const s = await setup(opts);
  try { await s.page.goto(BASE + path); await fn(s); } catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  console.log('=== ' + name); console.log(s.log.join('\n'));
  await s.browser.close();
}
const links = p => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map(l => l.getAttribute('href')));
(async () => {
  await run('K-12a focus on initial page (control)', '/pf1', async ({ page, log }) => { await sleep(300); await page.focus('#f1'); await sleep(400); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-12b focus after ClientRouter navigation', '/pf1', async ({ page, log }) => { await page.click('#topf2'); await sleep(600); await page.focus('#f2'); await sleep(400); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-12c hover after navigation (control)', '/pf1', async ({ page, log }) => { await page.click('#topf2'); await sleep(600); await page.hover('#f2'); await sleep(400); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-12d dynamic link (load strategy) on initial page (control)', '/pf2', async ({ page, log }) => { await sleep(300); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/z4'; a.dataset.astroPrefetch = 'load'; a.textContent = 'z4'; document.querySelector('#dyn').append(a); }); await sleep(400); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-12e dynamic link (load strategy) after navigation', '/pf1', async ({ page, log }) => { await page.click('#topf2'); await sleep(600); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/z4'; a.dataset.astroPrefetch = 'load'; a.textContent = 'z4'; document.querySelector('#dyn').append(a); }); await sleep(400); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-20 same URL different spellings', '/pf1', async ({ page, log }) => { await sleep(300); await page.evaluate(() => { for (const u of ['/z', 'http://127.0.0.1:4321/z', './z', '/z?']) window.pf(u); }); await sleep(800); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-35 svg <a data-astro-prefetch> hover', '/a', async ({ page, log }) => { await sleep(300); await page.hover('#svgb rect'); await sleep(500); await page.focus('#svgb').catch(() => {}); await sleep(300); log.push('links=' + JSON.stringify(await links(page))); });
  await run('K-39 load strategy timing', '/loadpf', async ({ page, log }) => { await page.waitForFunction(() => window.__loadAt, null, { timeout: 5000 }); const t = await page.evaluate(() => ({ load: window.__loadAt, pf: performance.getEntriesByType('resource').filter(e => e.name.endsWith('/z3')).map(e => e.startTime) })); log.push(JSON.stringify(t)); });
  for (const [label, id] of [['nocache', 'nc'], ['cached', 'cc'], ['nocache full-nav', 'ncr'], ['cached full-nav', 'ccr']]) {
    await run('K-21 prefetch then navigate: ' + label, '/pfc', async ({ page, log }) => { await sleep(300); await hits(true); await page.hover('#' + id); await sleep(800); await page.click('#' + id); await sleep(800); log.push('server hits: ' + JSON.stringify(await hits())); });
  }
})();
