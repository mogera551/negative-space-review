const { withPage, clearLogs, logs, echos, sleep, BASE } = require('./lib.cjs');
(async () => {
  for (const btn of ['bslow', 'bslown']) {
    await clearLogs();
    console.log('== J27 double submit 100ms', btn, JSON.stringify(await withPage(async (page) => {
      await page.goto(BASE + '/vt/form');
      await page.click('#' + btn, { noWaitAfter: true }); await sleep(100);
      await page.click('#' + btn, { noWaitAfter: true, timeout: 2000 }).catch((e) => console.log('  click2 err', e.message.split('\n')[0]));
      await sleep(1500);
      return { url: page.url(), h: await page.textContent('#h').catch(() => null), echos: (await echos()).map((e) => e.p) };
    })));
  }
  await clearLogs();
  console.log('== J37 cut', JSON.stringify(await withPage(async (page) => {
    await page.goto(BASE + '/vt/form'); await page.click('#bcut'); await sleep(1500);
    return { url: page.url(), h: await page.textContent('#h').catch(() => null), echos: await echos() };
  })));
})();
