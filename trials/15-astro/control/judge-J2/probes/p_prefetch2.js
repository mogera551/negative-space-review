// K-12 re-check: move the mouse away so hover cannot trigger; focus only via keyboard-like focus()
const { setup, sleep, BASE } = require('./lib');
const links = p => p.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map(l => l.getAttribute('href')));
(async () => {
  for (const [name, nav] of [['initial page (control)', false], ['after ClientRouter navigation', true]]) {
    const s = await setup();
    await s.page.goto(BASE + (nav ? '/pf1' : '/pf2'));
    if (nav) { await s.page.click('#topf2'); await sleep(600); }
    await s.page.mouse.move(700, 500); await sleep(300);
    await s.page.evaluate(() => { const a = document.createElement('a'); a.href = '/z3'; a.id = 'late'; a.textContent = 'late'; a.style.cssText = 'position:absolute;left:300px;top:300px'; document.body.append(a); });
    await sleep(300);
    const before = await links(s.page);
    await s.page.focus('#late'); await sleep(500);
    console.log('=== K-12 focus ' + name); console.log('before focus=' + JSON.stringify(before) + ' after focus=' + JSON.stringify(await links(s.page))); console.log(s.log.join('\n'));
    await s.browser.close();
  }
})();
