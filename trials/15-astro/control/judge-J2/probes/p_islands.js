// K-22 K-23 K-24 K-25 K-36 K-49 K-50 K-51
const { setup, hits, sleep, BASE } = require('./lib');
async function run(name, path, fn) {
  const s = await setup();
  let resp;
  try { resp = await s.page.goto(BASE + path); s.log.push('page status=' + resp.status()); await sleep(1200); await fn(s); } catch (e) { s.log.push('PROBE-EXC ' + e.message); }
  console.log('=== ' + name); console.log(s.log.join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-22 props types', '/isl-types', async ({ page, log }) => { log.push(await page.textContent('#props')); });
  await run('K-22 BigInt', '/isl-bigint', async ({ page, log }) => { log.push((await page.textContent('body')).slice(0, 200)); });
  await run('K-22 circular', '/isl-circ', async ({ page, log }) => { log.push((await page.textContent('body')).slice(0, 200)); });
  await run('K-23 fallback with comment', '/isl-comment', async ({ page, log }) => { log.push('wrap=' + await page.evaluate(() => document.querySelector('#wrap').innerHTML.replace(/<script[\s\S]*?<\/script>/g, '<script/>'))); log.push('wrap2=' + await page.evaluate(() => document.querySelector('#wrap2').innerHTML.replace(/<script[\s\S]*?<\/script>/g, '<script/>'))); });
  await run('K-25 island throws / redirects', '/isl-fail', async ({ page, log }) => { log.push('w1=' + await page.evaluate(() => document.querySelector('#w1').innerText)); log.push('w2=' + await page.evaluate(() => document.querySelector('#w2').innerText)); });
  await run('K-36 island redirected by middleware', '/isl-guard', async ({ page, log }) => { log.push('w3=' + await page.evaluate(() => document.querySelector('#w3').innerHTML.slice(0, 600))); log.push('titles=' + await page.evaluate(() => document.querySelectorAll('title').length) + ' vt-meta=' + await page.evaluate(() => !!document.querySelector('[name="astro-view-transitions-enabled"]')) + ' loginScriptRan=' + await page.evaluate(() => window.__loginScriptRan)); });
  await run('K-49 Referer: direct', '/il2?direct=1', async ({ page, log }) => { log.push(await page.textContent('#ref')); });
  await run('K-49 Referer: after ClientRouter nav', '/il1?from=a', async ({ page, log }) => { await page.click('#toil2'); await sleep(1500); log.push(await page.textContent('#ref')); });
  await run('K-50 island inside persist', '/pi1', async ({ page, log }) => { await fetch(BASE + '/refcount?reset'); await page.click('#topi2'); await sleep(1500); log.push('island renders on server after nav: ' + JSON.stringify(await (await fetch(BASE + '/refcount')).json())); log.push('ref text=' + await page.textContent('#ref')); });
})().then(async () => {
  // K-24: island URL per render
  const u = [];
  for (let i = 0; i < 2; i++) { const h = await (await fetch(BASE + '/isl-simple')).text(); u.push((h.match(/rel="preload" as="fetch" href="([^"]+)"/) || [])[1]); }
  console.log('=== K-24 island URL across two renders'); console.log(u.join('\n')); console.log('same=' + (u[0] === u[1]));
  // K-51: POST null body to island endpoint
  console.log('=== K-51 POST bodies to island endpoint');
  for (const body of ['null', '{}', '"x"', 'nope']) { const r = await fetch(BASE + '/_server-islands/Simple', { method: 'POST', body, headers: { 'content-type': 'application/json' } }); console.log(body + ' -> ' + r.status); }
});
