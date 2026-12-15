// fetch the redirecting island URL from the browser to see what replaceServerIsland gets (p1 :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/c');
  const html = await (await fetch('http://127.0.0.1:4321/island-misc')).text();
  const u = html.match(/fetch\("(\/_server-islands\/RedirIsl[^"]*)"/)[1];
  console.log(await p.evaluate(async (u) => { const r = await fetch(u); let t; try { t = await r.text(); } catch (e) { t = 'TEXT THREW: ' + e.message; } return r.status + ' ' + r.headers.get('content-type') + ' ' + JSON.stringify(t); }, u));
  await b.close();
})();
