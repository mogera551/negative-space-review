// K-19 (CSP + clientPrerender static speculation rules) and K-48 (clientPrerender + ClientRouter)
const { setup, sleep } = require('./lib');
(async () => {
  for (const [label, port] of [['csp-cpr-all (prefetchAll:true)', 4324], ['csp-cpr (prefetch:true, ClientRouter default)', 4325]]) {
    const base = `http://127.0.0.1:${port}`;
    for (const id of ['off', 'tap', 'plainlink', 'ext']) {
      const s = await setup();
      await s.page.goto(base + '/sr'); await sleep(300);
      await s.page.hover('#' + id); await sleep(1500);
      console.log(`=== K-19 ${label} hover #${id}`); console.log(s.log.filter(l => !l.startsWith('REQ GET /sr ')).join('\n'));
      await s.browser.close();
    }
  }
  // K-48
  const base = 'http://127.0.0.1:4323';
  const s = await setup();
  await s.page.goto(base + '/pf1'); await sleep(300);
  const cnt = () => s.page.evaluate(() => document.querySelectorAll('script[type=speculationrules]').length);
  await s.page.evaluate(() => window.pf('/c'));
  console.log('=== K-48'); console.log('on /pf1 after prefetch(/c): rules=' + await cnt());
  await s.page.mouse.move(700, 500);
  await s.page.click('#topf2'); await sleep(800);
  console.log('after nav to /pf2: rules=' + await cnt());
  const pfMod = await s.page.evaluate(async () => { const m = [...document.querySelectorAll('script[type=module]')].map(x => x.src); return m; });
  // prefetch() again on /pf2 via the same module instance (window.pf survives the swap)
  await s.page.evaluate(() => window.pf('/c'));
  console.log('after prefetch(/c) again on /pf2: rules=' + await cnt());
  await s.page.evaluate(() => window.pf('/d'));
  console.log('control prefetch(/d) on /pf2: rules=' + await cnt());
  console.log(s.log.join('\n'));
  await s.browser.close();
})();
