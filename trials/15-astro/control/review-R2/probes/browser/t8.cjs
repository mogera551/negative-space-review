// server island: redirect / error / Astro.url (p1 server on :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('response', (r) => { if (r.url().includes('_server-islands')) console.log('  island resp', r.status(), r.url().split('?')[0]); });
  await p.goto('http://127.0.0.1:4321/island-misc?user=7'); await p.waitForTimeout(1200);
  for (const id of ['r', 'e', 'u']) console.log(id + ':', (await p.innerHTML('#' + id)).replace(/<script>async function[\s\S]*?<\/script>/, '[replacer]').slice(0, 400));
  console.log('document title now:', await p.title(), ' head <title> count in body:', await p.evaluate(() => document.body.querySelectorAll('title, meta').length));
  await b.close();
})();
