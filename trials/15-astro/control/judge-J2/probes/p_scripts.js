// K-09 K-10 K-15 K-47 ; K-42 K-43 K-31 K-13
const { setup, sleep, BASE } = require('./lib');
async function run(name, path, fn, opts) {
  const s = await setup(opts);
  try { await s.page.goto(BASE + path); await fn(s); } catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  const st = await s.page.evaluate(() => ({ url: location.pathname, h: document.querySelector('#h')?.textContent, title: document.title, body: document.body.innerText.slice(0, 80) })).catch(e => ({ err: e.message }));
  console.log('=== ' + name); console.log(JSON.stringify(st)); console.log(s.log.join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-09 direct load order', '/so', async ({ page }) => { await sleep(1500); console.log('order: ' + JSON.stringify(await page.evaluate(() => window.__order))); });
  await run('K-09 via ClientRouter', '/b', async ({ page }) => { await page.evaluate(() => window.nav0 = 1); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/so'; a.id = 'toso'; a.textContent = 'so'; document.body.append(a); }); await page.click('#toso'); await sleep(2000); console.log('order: ' + JSON.stringify(await page.evaluate(() => window.__order))); });
  await run('K-10 inline script s1->s2->s1', '/s1', async ({ page }) => { await page.click('#tos2'); await sleep(500); await page.click('#tos1'); await sleep(500); console.log('s1count=' + await page.evaluate(() => window.__s1count)); });
  await run('K-15 head script identity', '/hs1', async ({ page }) => {
    await page.evaluate(() => { window.__hsEl = document.querySelector('#hscript'); window.__hsEl.dataset.mark = 'm'; });
    await page.click('#tohs2'); await sleep(600);
    console.log('same element=' + await page.evaluate(() => document.querySelector('#hscript') === window.__hsEl) + ' mark=' + await page.evaluate(() => document.querySelector('#hscript')?.dataset.mark) + ' hs=' + await page.evaluate(() => window.__hs) + ' count=' + await page.evaluate(() => document.querySelectorAll('#hscript').length));
  });
  await run('K-47 direct', '/types', async ({ page }) => { await sleep(300); console.log('ran: ' + JSON.stringify(await page.evaluate(() => window.__ty))); });
  await run('K-47 via ClientRouter', '/b', async ({ page }) => { await page.evaluate(() => { const a = document.createElement('a'); a.href = '/types'; a.id = 'tot'; a.textContent = 't'; document.body.append(a); }); await page.click('#tot'); await sleep(800); console.log('ran: ' + JSON.stringify(await page.evaluate(() => window.__ty))); });
  await run('K-42 duplicate transition:name', '/dup1', async ({ page }) => { await page.evaluate(() => window.addEventListener('unhandledrejection', e => (window.__ur ||= []).push(String(e.reason)))); await page.click('#todup2'); await sleep(1000); console.log('unhandled: ' + JSON.stringify(await page.evaluate(() => window.__ur))); });
  await run('K-42 control: unique names (dup2->dup1 reversed has dup on target)', '/dup2', async ({ page }) => { await page.evaluate(() => window.addEventListener('unhandledrejection', e => (window.__ur ||= []).push(String(e.reason)))); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/b'; a.id = 'tob'; a.textContent = 'b'; document.body.append(a); }); await page.click('#tob'); await sleep(1000); console.log('unhandled: ' + JSON.stringify(await page.evaluate(() => window.__ur))); });
  await run('K-43 persist name with quote', '/q1', async ({ page }) => { await page.click('#toq2'); await sleep(1000); });
  await run('K-31 persist island props change p1->p2', '/p1', async ({ page }) => { await sleep(500); await page.click('#inc'); await page.click('#inc'); await page.click('#top2'); await sleep(1000); console.log('label=' + await page.textContent('#label') + ' count=' + await page.textContent('#count')); });
  await run('K-31 control same props p1->p3', '/p1', async ({ page }) => { await sleep(500); await page.click('#inc'); await page.click('#inc'); await page.click('#top3'); await sleep(1000); console.log('label=' + await page.textContent('#label') + ' count=' + await page.textContent('#count')); });
  await run('K-31 control persist-props pp0->pp', '/pp0', async ({ page }) => { await sleep(500); await page.click('#inc'); await page.click('#inc'); await page.click('#topp'); await sleep(1000); console.log('label=' + await page.textContent('#label') + ' count=' + await page.textContent('#count')); });
  await run('K-13 fade duration 0: computed durations during native transition', '/anim', async ({ page }) => {
    await page.evaluate(() => { document.addEventListener('astro:after-swap', () => { requestAnimationFrame(() => { window.__anims = document.getAnimations().map(a => (a.effect.pseudoElement || '') + ' ' + a.animationName + ' ' + a.effect.getComputedTiming().duration); }); }); });
    await page.click('#toanim2'); await sleep(800); console.log('anims: ' + JSON.stringify(await page.evaluate(() => window.__anims)));
  });
  await run('K-13 fade duration 0 in fallback=animate (no VT API)', '/anim', async ({ page }) => {
    await page.evaluate(() => { const mo = new MutationObserver(() => { const v = document.documentElement.getAttribute('data-astro-transition-fallback'); if (v) (window.__fb ||= []).push(v + ':' + document.getAnimations().map(a => a.animationName + ' ' + a.effect.getComputedTiming().duration).join('|')); }); mo.observe(document.documentElement, { attributes: true }); });
    await page.click('#toanim2'); await sleep(800); console.log('fb: ' + JSON.stringify(await page.evaluate(() => window.__fb)));
  }, { init: 'delete Document.prototype.startViewTransition;' });
})();
