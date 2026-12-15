const { withPage, sleep, BASE } = require('./lib.cjs');
(async () => {
  console.log('== J60 routePrefix=/blog/ with user page /blog/Ref', JSON.stringify(await withPage(async (page) => {
    const st = []; page.on('response', (r) => { if (r.url().includes('/blog/')) st.push(r.status() + ' ' + r.url().slice(0, 60)); });
    await page.goto(BASE + '/si/params/x'); await sleep(1500);
    return { responses: st, body: await page.evaluate(() => document.body.innerHTML.replace(/<script>.*?<\/script>/s, '<script…>').slice(0, 300)) };
  })));
})();
