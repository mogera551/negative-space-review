// J-09/J-16 formenctype, J-42/J-50 formmethod GET, J-56 target=_blank, J-14 POST non-HTML, J-27 double submit, J-37 cut, J-58 back/forward after POST
const { withPage, clearLogs, logs, echos, sleep, BASE } = require('./lib.cjs');
async function run(name, fn) {
  await clearLogs();
  const out = await withPage(fn);
  console.log('==', name, JSON.stringify(out));
}
(async () => {
  for (const [id, label] of [['b1-enc','J09 router: form(no enctype)+formenctype=urlenc'],['b1r-enc','J09 native ctrl'],['b2-mp','J16 router: form urlenc + formenctype=multipart'],['b2r-mp','J16 native ctrl'],['b1-plain','ctrl router plain post'],['b1-GET','J42 router formmethod=GET'],['b1-get','J42 ctrl formmethod=get'],['b1r-GET','J42 native ctrl formmethod=GET']]) {
    await run(label, async (page) => {
      await page.goto(BASE + '/vt/form'); await page.click('#' + id); await page.waitForSelector('#rec'); await sleep(200);
      return { url: page.url(), rec: await page.textContent('#rec'), echos: await echos() };
    });
  }
  await run('J56 target=_blank via router', async (page, { ctx }) => {
    await page.goto(BASE + '/vt/form');
    const pagesBefore = ctx.pages().length;
    await page.click('#bblank'); await sleep(1500);
    return { url: page.url(), pages: ctx.pages().map((p) => p.url()), pagesBefore };
  });
  await run('J56 native ctrl (JS disabled)', async (page, { browser }) => {
    const c2 = await browser.newContext({ javaScriptEnabled: false }); const p2 = await c2.newPage();
    await p2.goto(BASE + '/vt/form'); await p2.click('#bblank'); await sleep(1500);
    return { url: p2.url(), pages: c2.pages().map((p) => p.url()) };
  });
  await run('J14 POST returning JSON', async (page) => {
    await page.goto(BASE + '/vt/form'); await page.click('#bjson'); await sleep(1500);
    return { url: page.url(), body: (await page.textContent('body')).slice(0, 100), log: (await logs()).filter((l) => l.p.startsWith('/vt/json')) };
  });
  await run('J27 double submit 100ms apart', async (page) => {
    await page.goto(BASE + '/vt/form');
    await page.click('#bslow'); await sleep(100); await page.click('#bslow').catch((e) => 'click2 err ' + e.message); await sleep(1500);
    return { url: page.url(), echos: await echos() };
  });
  await run('J37 POST processed then response lost', async (page) => {
    await page.route('**/vt/cut', async (route) => {
      if (route.request().method() === 'POST') { await route.fetch(); await route.abort('connectionreset'); } else route.continue();
    });
    await page.goto(BASE + '/vt/form'); await page.click('#bcut'); await sleep(1500);
    return { url: page.url(), h: await page.textContent('#h').catch(() => null), echos: await echos() };
  });
  await run('J58 POST, back, forward', async (page) => {
    await page.goto(BASE + '/vt/form'); await page.click('#b1-plain'); await page.waitForSelector('#rec');
    const r1 = await page.textContent('#rec');
    await page.goBack(); await sleep(800); const u2 = page.url(); const h2 = await page.textContent('#h');
    await page.goForward(); await sleep(800); const u3 = page.url(); const r3 = await page.textContent('#rec').catch(() => null);
    return { r1, u2, h2, u3, r3, echos: await echos() };
  });
})();
