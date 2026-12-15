// formmethod="DIALOG" (uppercase) and route announcer text (p1 :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(B + '/dlg'); await p.waitForTimeout(300);
  await p.click('#close'); await p.waitForTimeout(800);
  console.log('formmethod=DIALOG: url', p.url(), ' echo:', (await p.textContent('#echo').catch(() => '(no echo; dialog open=' + 'n/a)')).slice(0, 30));
  const p2 = await b.newPage(); await p2.setContent('<dialog id="d" open><form method="post" action="http://127.0.0.1:4321/echo"><button id="close" formmethod="DIALOG">close</button></form></dialog>');
  await p2.click('#close'); await p2.waitForTimeout(500); console.log('native: url', p2.url(), ' dialog open:', await p2.evaluate(() => document.getElementById('d')?.open));
  await p.goto(B + '/a'); await p.waitForTimeout(300);
  await p.evaluate(() => { const a = document.createElement('a'); a.href = '/notitle'; a.id = 'nt'; a.textContent = 'nt'; document.body.append(a); });
  await p.click('#nt'); await p.waitForTimeout(500);
  console.log('announcer:', await p.evaluate(() => [...document.querySelectorAll('.astro-route-announcer')].map((d) => d.getAttribute('aria-live') + ':' + d.textContent)));
  await b.close();
})();
