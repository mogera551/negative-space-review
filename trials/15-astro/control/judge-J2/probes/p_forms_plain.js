// Controls without ClientRouter for K-03 K-04 K-18 ; and K-01 link + before-preparation formData
const { setup, sleep, BASE } = require('./lib');
async function run(name, path, fn) {
  const s = await setup();
  try { await s.page.goto(BASE + path); await fn(s); } catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  const pages = s.context.pages();
  const st = [];
  for (const p of pages) st.push(await p.evaluate(() => ({ url: location.pathname + location.search, m: document.querySelector('#m')?.textContent, b: document.querySelector('#b')?.textContent?.slice(0, 60), dlg: document.querySelector('#dlg')?.open })).catch(e => ({ err: e.message })));
  console.log('=== ' + name); console.log(JSON.stringify(st)); console.log(s.log.join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-03 control plain target=_blank', '/forms-plain', async ({ page }) => { await page.click('#b-blank'); await sleep(1500); });
  await run('K-04 control plain formmethod=GET', '/forms-plain', async ({ page }) => { await page.click('#b-GET'); await sleep(800); });
  await run('K-04 control plain formmethod=DIALOG', '/forms-plain', async ({ page }) => { await page.click('#b-dialog'); await sleep(800); });
  await run('K-18 control plain formenctype', '/forms-plain', async ({ page }) => { await page.click('#b-enc'); await sleep(800); });
  await run('K-18 control plain GET file', '/forms-plain', async ({ page }) => { await page.setInputFiles('#up', { name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }); await page.click('#b-file'); await sleep(800); });
  await run('K-01d link click + before-preparation sets formData', '/lnk', async ({ page, log }) => {
    await page.evaluate(() => document.addEventListener('astro:before-preparation', e => { const fd = new FormData(); fd.append('a', 'b'); e.formData = fd; }));
    await page.click('#toecho'); await sleep(1000);
  });
})();
