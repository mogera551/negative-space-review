// K-01 K-03 K-04 K-05 K-06 K-18 : form / formData handling in ClientRouter
const { setup, hits, sleep, BASE } = require('./lib');
async function run(name, fn) {
  const s = await setup();
  try { await s.page.goto(BASE + '/forms'); await s.page.evaluate(() => { window.__marker = 1; document.addEventListener('astro:page-load', () => (window.__pl = (window.__pl || 0) + 1)); }); await fn(s); }
  catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  const st = await s.page.evaluate(() => ({ url: location.pathname + location.search, h: document.querySelector('#h')?.textContent, m: document.querySelector('#m')?.textContent, b: document.querySelector('#b')?.textContent, marker: window.__marker ?? null, pages: 0 })).catch(e => ({ err: e.message }));
  st.pages = s.context.pages().length;
  console.log('=== ' + name); console.log(JSON.stringify(st)); console.log(s.log.join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-01a navigate(href,{formData}) no sourceElement', async ({ page, log }) => {
    const r = await page.evaluate(async () => { const fd = new FormData(); fd.append('k', 'v'); try { await window.nav('/echo', { formData: fd }); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
    log.push('navigate result: ' + r); await sleep(500);
  });
  await run('K-01b navigate with sourceElement outside form', async ({ page, log }) => {
    const r = await page.evaluate(async () => { const fd = new FormData(); fd.append('k', 'v'); try { await window.nav('/echo', { formData: fd, sourceElement: document.querySelector('#outside') }); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
    log.push('navigate result: ' + r); await sleep(500);
  });
  await run('K-01c control: navigate with sourceElement=form', async ({ page, log }) => {
    const r = await page.evaluate(async () => { const fd = new FormData(); fd.append('k', 'v'); try { await window.nav('/echo', { formData: fd, sourceElement: document.querySelector('#f-enc') }); return 'resolved'; } catch (e) { return 'rejected: ' + e.message; } });
    log.push('navigate result: ' + r); await sleep(500);
  });
  await run('K-03 form target=_blank', async ({ page, context }) => { await page.click('#b-blank'); await sleep(1000); });
  await run('K-04a formmethod=GET (upper)', async ({ page }) => { await page.click('#b-GET'); await sleep(800); });
  await run('K-04b formmethod=get (lower, control)', async ({ page }) => { await page.click('#b-get'); await sleep(800); });
  await run('K-04c formmethod=DIALOG', async ({ page, log }) => { await page.click('#b-dialog'); await sleep(800); log.push('dialog open=' + await page.evaluate(() => document.querySelector('#dlg')?.open).catch(() => 'n/a')); });
  await run('K-05a GET form relative formaction', async ({ page }) => { await page.click('#b-fa'); await sleep(800); });
  await run('K-05b GET form absolute formaction (control)', async ({ page }) => { await page.click('#b-faabs'); await sleep(800); });
  await run('K-06 POST form -> JSON response', async ({ page }) => { await page.click('#b-json'); await sleep(1000); });
  await run('K-06b POST form, before-preparation preventDefault', async ({ page }) => { await page.evaluate(() => document.addEventListener('astro:before-preparation', e => e.preventDefault())); await page.click('#b-enc'); await sleep(1000); });
  await run('K-18a formenctype urlencoded on button', async ({ page }) => { await page.click('#b-enc'); await sleep(800); });
  await run('K-18b GET form with file', async ({ page }) => { await page.setInputFiles('#up', { name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }); await page.click('#b-file'); await sleep(800); });
})();
