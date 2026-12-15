// More ClientRouter probes: persist name containing a quote, 404 target, throwing loader, head script identity
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch();
  const run = async (label, fn) => {
    const p = await (await b.newContext()).newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).split('\n')[0]));
    p.on('console', (m) => { if (m.text().includes('[astro]') || m.type() === 'error') errs.push('console:' + m.text().split('\n')[0]); });
    await fn(p); console.log(label, 'errors', JSON.stringify(errs));
  };
  await run('persist-quote', async (p) => {
    await p.goto(BASE + '/vt/p1'); await p.evaluate(() => { window.__m = 1; });
    await p.click('#top2'); await p.waitForTimeout(800);
    console.log('persist-quote url', new URL(p.url()).pathname, 'h1', await p.evaluate(() => document.querySelector('h1')?.textContent), 'title', await p.title(), 'same doc', await p.evaluate(() => window.__m === 1));
  });
  await run('404', async (p) => {
    await p.goto(BASE + '/vt/p1'); await p.evaluate(() => { window.__m = 1; });
    await p.click('#to404'); await p.waitForTimeout(800);
    console.log('404 url', new URL(p.url()).pathname, 'same doc', await p.evaluate(() => window.__m === 1), 'title', await p.title());
  });
  await run('loader-throws', async (p) => {
    await p.goto(BASE + '/vt/l1'); await p.evaluate(() => { window.__m = 1; });
    await p.click('#toloader'); await p.waitForTimeout(800);
    console.log('loader-throws url', new URL(p.url()).pathname + new URL(p.url()).search, 'h1', await p.evaluate(() => document.querySelector('h1')?.textContent), 'same doc', await p.evaluate(() => window.__m === 1));
    await p.click('#tob').catch(() => {}); await p.waitForTimeout(800);
    console.log('loader-throws then next nav (to /vt/b) url', new URL(p.url()).pathname);
  });
  await run('head-script', async (p) => {
    await p.goto(BASE + '/vt/a');
    await p.evaluate(() => { for (const s of document.head.querySelectorAll('script[src]')) s.__tag = 'old'; });
    await p.click('#tob'); await p.waitForTimeout(800);
    console.log('head-script after nav', JSON.stringify(await p.evaluate(() => [...document.head.querySelectorAll('script[src]')].map((s) => [s.getAttribute('src').slice(0, 40), s.__tag ?? 'new element']))));
  });
  await b.close();
})();
