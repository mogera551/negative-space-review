// Session cookie is Secure in production; over plain http on a non-localhost host the browser drops it.
// p1 started a second time with HOST=0.0.0.0 PORT=47433; HOSTIP = machine address.
const { chromium } = require('playwright');
const ip = process.env.HOSTIP || '192.0.2.2';
(async () => {
  const b = await chromium.launch();
  for (const host of ['127.0.0.1', ip]) {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    await p.goto(`http://${host}:47433/sess-page`);
    await p.goto(`http://${host}:47433/sess-read`);
    console.log(host, await p.textContent('#r'), ' cookies:', (await ctx.cookies()).map((c) => c.name));
    await ctx.close();
  }
  await b.close();
})();
