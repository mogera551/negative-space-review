// View transitions / ClientRouter probes (production build, Chromium)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const log = async () => (await fetch(BASE + '/vt/echolog')).json();
const clr = () => fetch(BASE + '/vt/echolog', { method: 'DELETE' });
const settle = (p) => p.waitForTimeout(800);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' || m.text().includes('[astro]')) errs.push('console:' + m.text()); });

  // 1. inline script re-execution A -> B -> A (link) and back
  await p.goto(BASE + '/vt/a');
  console.log('1 initial inlineCount', await p.evaluate(() => window.inlineCount));
  await p.click('#tob'); await settle(p);
  await p.click('#toa'); await settle(p);
  console.log('1 after A->B->A inlineCount', await p.evaluate(() => window.inlineCount), 'page', await p.textContent('#page'));
  await p.goBack(); await settle(p); await p.goBack(); await settle(p);
  console.log('1 after back,back inlineCount', await p.evaluate(() => window.inlineCount), 'page', await p.textContent('#page'));

  // 2. formmethod="GET" (upper case) vs "get"
  for (const id of ['getLower', 'getUpper']) {
    await clr(); await p.goto(BASE + '/vt/form'); await p.click('#' + id); await settle(p);
    console.log('2', id, 'url', p.url(), 'method', await p.textContent('#method').catch(() => '?'), 'server', JSON.stringify(await log()));
  }
  // 2b. native behaviour (no ClientRouter): data-astro-reload on form
  await clr(); await p.goto(BASE + '/vt/form');
  await p.evaluate(() => document.getElementById('f1').setAttribute('data-astro-reload', ''));
  await p.click('#getUpper'); await settle(p);
  console.log('2b native getUpper url', p.url(), 'server', JSON.stringify(await log()));

  // 3/4. navigate() with formData and no form sourceElement
  for (const id of ['navfd', 'navfd2']) {
    await clr(); errs.length = 0; await p.goto(BASE + '/vt/form'); await p.click('#' + id); await settle(p);
    console.log('3', id, 'url', p.url(), 'err div', await p.textContent('#err').catch(() => '(navigated)'), 'server', JSON.stringify(await log()), 'pageerrors', JSON.stringify(errs));
  }
  // 5. POST form whose response is not HTML
  await clr(); await p.goto(BASE + '/vt/form'); await p.click('#tojson'); await settle(p);
  console.log('5 tojson url', p.url(), 'body', (await p.content()).slice(0, 200), 'server', JSON.stringify(await log()));
  // 6. formenctype on submitter
  for (const id of ['urlenc', 'mp']) {
    await clr(); await p.goto(BASE + '/vt/form'); await p.click('#' + id); await settle(p);
    console.log('6', id, 'server', JSON.stringify((await log()).map((x) => [x.m, x.ct])));
  }
  // 6b. native browser control for formenctype
  await clr(); await p.goto(BASE + '/vt/form');
  await p.evaluate(() => document.getElementById('f3').setAttribute('data-astro-reload', ''));
  await p.click('#mp'); await settle(p);
  console.log('6b native mp', JSON.stringify((await log()).map((x) => [x.m, x.ct])));

  // 7. before-swap attribute writability
  await p.goto(BASE + '/vt/events'); await p.click('#go'); await settle(p);
  console.log('7 before-swap', await p.evaluate(() => sessionStorage.getItem('ev')));
  await b.close();
})();
