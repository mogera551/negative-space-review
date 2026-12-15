// third-party history.pushState with its own state object, then traverse; observe router index / directions (p1 :4321)
// run with THIRD=0 for the control (no third-party pushState)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
const third = process.env.THIRD !== '0';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  await p.goto(B + '/a'); await p.waitForTimeout(300);
  if (third) {
    await p.evaluate(() => history.pushState({ modal: true }, '', '/a?modal=1'));
    await p.goBack(); await p.waitForTimeout(500);
    await p.goForward(); await p.waitForTimeout(500);
    console.log('state after forward to 3rd-party entry:', JSON.stringify(await p.evaluate(() => history.state)));
  }
  await p.click('#tob'); await p.waitForTimeout(600);
  console.log('history.state.index after click to /b:', await p.evaluate(() => String(history.state.index)));
  await p.evaluate(() => { window.__dirs = []; document.addEventListener('astro:before-preparation', (e) => window.__dirs.push(e.navigationType + ':' + e.direction + '->' + e.to.pathname)); });
  await p.click('#toc'); await p.waitForTimeout(600);
  await p.goBack(); await p.waitForTimeout(600);
  await p.goForward(); await p.waitForTimeout(600);
  console.log(third ? 'with 3rd-party state:' : 'control:', 'directions for push, back, forward:', await p.evaluate(() => window.__dirs));
  await b.close();
})();
