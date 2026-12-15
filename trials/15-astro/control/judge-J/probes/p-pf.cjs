const { withPage, sleep, BASE, clearLogs, logs } = require('./lib.cjs');
async function run(name, fn) { await clearLogs(); const out = await withPage(fn); console.log('==', name, JSON.stringify(out)); }
const L = async (f) => (await logs()).filter(f).map((l) => `${l.m} ${l.host} ${l.p} purpose=${l.purpose}`);
(async () => {
  await run('J08 prefetch of same-origin URL redirecting cross-origin', async (page) => {
    const reqs = []; page.on('request', (r) => reqs.push(r.url()));
    await page.goto(BASE + '/pf/a'); await sleep(1500);
    return { browserReqs: reqs.filter((u) => u.includes('/pf/redir') || u.includes('/pf/ext')), server: await L((l) => l.p.startsWith('/pf/redir') || l.p.startsWith('/pf/ext')) };
  });
  await run('J32 prefetch then click (nocache vs maxage)', async (page) => {
    await page.goto(BASE + '/pf/c32'); await sleep(1000);
    await page.click('#nc'); await sleep(800); await page.click('#back'); await sleep(800);
    await page.click('#mx'); await sleep(800);
    return await L((l) => l.p.startsWith('/pf/nocache') || l.p.startsWith('/pf/maxage'));
  });
  await run('J43 hover data-astro-reload link', async (page) => {
    await page.goto(BASE + '/pf/a'); await page.hover('#reload'); await sleep(600);
    return await L((l) => l.p.startsWith('/pf/reloadtarget'));
  });
  await run('J53 hover /pf/logout (middleware session)', async (page, { ctx }) => {
    await page.goto(BASE + '/pf/a'); await page.hover('#logout'); await sleep(600);
    const cookies = await ctx.cookies();
    return { server: await L((l) => l.p.startsWith('/pf/logout')), cookies: cookies.map((c) => c.name) };
  });
  await run('J36 dynamic load-link: direct open', async (page) => {
    await page.goto(BASE + '/pf/dyn'); await sleep(300); await page.click('#add'); await sleep(800);
    return await L((l) => l.p.startsWith('/pf/dyntarget'));
  });
  await run('J36 dynamic load-link: after router navigation', async (page) => {
    await page.goto(BASE + '/pf/a'); await page.click('#todyn'); await sleep(800);
    const viaRouter = await page.evaluate(() => document.querySelector('h1').textContent);
    await page.click('#add'); await sleep(800);
    return { viaRouter, server: await L((l) => l.p.startsWith('/pf/dyntarget')) };
  });
  await run('J61 prefetch() same URL different spellings', async (page) => {
    await page.goto(BASE + '/pf/prog'); await page.waitForFunction(() => window.pf);
    await page.evaluate(() => { window.pf('/vt/a'); window.pf(location.origin + '/vt/a'); window.pf('./../vt/a'); window.pf('/vt/a'); });
    await sleep(800);
    return { links: await page.evaluate(() => [...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.getAttribute('href'))), server: await L((l) => l.p === '/vt/a') };
  });
})();
