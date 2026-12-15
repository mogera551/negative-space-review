// transition:persist / persist-props with a Preact island (p4 on :47431)
// pages p1<->p2: label prop differs; p5<->p6: label prop identical (control)
const { chromium } = require('playwright');
const B = process.env.B || 'http://127.0.0.1:47431';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  const snap = async () => ({ a: (await p.textContent('#a .label')) + ' n=' + (await p.textContent('#a .n')), b: (await p.textContent('#b .label')) + ' n=' + (await p.textContent('#b .n')) });
  for (const [x, y] of [['p1', 'p2'], ['p5', 'p6']]) {
    await p.goto(B + '/' + x); await p.waitForTimeout(800);
    await p.click('#a .inc'); await p.click('#a .inc'); await p.click('#b .inc');
    console.log(x, 'before:', await snap());
    await p.click('#go'); await p.waitForURL('**/' + y); await p.waitForTimeout(800);
    console.log(y, 'after nav:', await snap());
  }
  await b.close();
})();
