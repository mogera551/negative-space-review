const { withPage, sleep, BASE } = require('./lib.cjs');
(async () => {
  console.log('== J01 two islands setting session without cookie', JSON.stringify(await withPage(async (page, { ctx }) => {
    const sc = []; page.on('response', async (r) => { if (r.url().includes('_server-islands')) { const h = await r.headerValue('set-cookie'); sc.push(h && h.split(';')[0]); } });
    await page.goto(BASE + '/si/sess2'); await page.waitForFunction(() => document.querySelectorAll('.si').length === 2); await sleep(500);
    const islands = await page.$$eval('.si', (els) => els.map((e) => e.textContent));
    const cookie = (await ctx.cookies()).find((c) => c.name === 'astro-session');
    const dump = await (await fetch(BASE + '/ss/dump', { headers: { cookie: 'astro-session=' + cookie.value } })).text();
    return { islands, setCookies: sc, finalCookie: cookie.value, dump };
  })));
})();
