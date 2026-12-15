const { withPage, clearLogs, logs, echos, sleep, BASE } = require('./lib.cjs');
(async () => {
  for (const gap of [100, 400]) {
  await clearLogs();
  console.log('== J27 double submit gap', gap, JSON.stringify(await withPage(async (page) => {
    await page.goto(BASE + '/vt/form');
    page.on('request', (r) => { if (r.method() === 'POST') console.log('  browser sent POST', r.url()); });
    page.on('requestfailed', (r) => console.log('  failed', r.method(), r.url(), r.failure()?.errorText));
    await page.click('#bslow', { noWaitAfter: true }); await sleep(gap);
    const c2 = await page.locator('#bslow').count();
    if (c2) await page.click('#bslow', { noWaitAfter: true, timeout: 2000 }).catch((e) => console.log('  click2 err', e.message.split('\n')[0]));
    else console.log('  button gone at second click');
    await sleep(1500);
    return { url: page.url(), echos: (await echos()).map((e) => e.m + ' ' + e.q), log: (await logs()).filter((l) => l.p.startsWith('/vt/echo')).map((l) => l.m) };
  })));
  }
  await clearLogs();
  console.log('== J37', JSON.stringify(await withPage(async (page) => {
    await page.route('**/vt/cut', async (route) => {
      if (route.request().method() === 'POST') {
        try { const r = await route.fetch(); console.log('  server answered', r.status()); } catch (e) { console.log('  fetch err', e.message); }
        await route.abort('connectionreset');
      } else route.continue();
    });
    await page.goto(BASE + '/vt/form'); await page.click('#bcut'); await sleep(1500);
    return { url: page.url(), h: await page.textContent('#h').catch(() => null), echos: await echos(), log: (await logs()).filter((l) => l.p.startsWith('/vt/cut')).map((l) => l.m) };
  })));
})();
