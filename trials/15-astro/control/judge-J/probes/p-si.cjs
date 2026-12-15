const { withPage, sleep, BASE, clearLogs, logs } = require('./lib.cjs');
async function run(name, fn) { await clearLogs(); const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
(async () => {
  await run('J07/J19 prop types', async (page) => {
    await page.goto(BASE + '/si/types'); await page.waitForSelector('#types', { timeout: 5000 });
    return JSON.parse(await page.textContent('#types'));
  });
  const r = await fetch(BASE + '/si/bigint'); console.log('== J30 bigint page status', r.status, (await r.text()).slice(0, 200).replace(/\n/g, ' '));
  for (const pol of ['none', 'no-referrer', 'origin', 'same-origin', 'strict-origin-when-cross-origin']) {
    await run('J02 referer policy ' + pol, async (page) => {
      await page.goto(BASE + '/si/ref/' + pol + '?user=42'); await page.waitForSelector('#ref', { timeout: 5000 });
      return JSON.parse(await page.textContent('#ref')).ref;
    });
  }
  await run('J10 params in island', async (page) => {
    await page.goto(BASE + '/si/params/hello'); await page.waitForSelector('#ref', { timeout: 5000 });
    return JSON.parse(await page.textContent('#ref'));
  });
  await run('J21 hanging island (6s)', async (page) => {
    await page.goto(BASE + '/si/hang'); await sleep(6000);
    return { fb: await page.textContent('#fb').catch(() => null) };
  });
  await run('J49 throwing island', async (page) => {
    const st = []; page.on('response', (r) => { if (r.url().includes('_server-islands')) st.push(r.status()); });
    await page.goto(BASE + '/si/throw'); await sleep(1500);
    return { islandStatus: st, fb: await page.textContent('#fb').catch(() => null) };
  });
  for (const q of ['', '?c']) {
    await run('J63 fallback comment ' + (q || 'none'), async (page) => {
      await page.goto(BASE + '/si/comment' + q); await page.waitForSelector('#ok', { timeout: 5000 });
      return { wrap: await page.evaluate(() => { const w = document.getElementById('wrap'); return [...w.childNodes].map((n) => n.nodeType === 8 ? '<!--' + n.data + '-->' : n.outerHTML || n.textContent).join(''); }) };
    });
  }
})();
