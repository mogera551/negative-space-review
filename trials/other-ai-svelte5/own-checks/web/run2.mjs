// My own checks for B02 (reset cancelled with preventDefault) and B03 (input right after reset in the same task).
import { createRequire } from 'node:module';
const require = createRequire('/tmp/htmx-work/repo/package.json');
const { chromium } = require('playwright-core');
const here = new URL('.', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const results = {};
for (const mode of ['prod', 'dev']) {
  const R = (results[mode] = {});
  const fresh = async () => {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body><div id="app"></div></body></html>');
    await page.addScriptTag({ path: here + `bundle.${mode}.js` });
    await page.evaluate(() => { window.c = S.mount(S.Reset, { target: document.getElementById('app') }); S.flushSync(); });
    return page;
  };
  const snap = (page) => page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 50)); S.flushSync();
    return { state: window.c.read().text, dom: document.getElementById('text').value };
  });
  // B02: a listener on the form cancels the reset
  for (const how of ['script', 'click', 'enter']) {
    const page = await fresh();
    await page.fill('#text', 'edit');
    await page.evaluate(() => document.getElementById('fr').addEventListener('reset', (e) => e.preventDefault()));
    if (how === 'script') await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById('fr')));
    if (how === 'click') await page.click('#reset');
    if (how === 'enter') { await page.focus('#reset'); await page.keyboard.press('Enter'); }
    R['B02_' + how] = await snap(page);
    await page.close();
  }
  // control: no cancel
  for (const how of ['script', 'click']) {
    const page = await fresh();
    await page.fill('#text', 'edit');
    if (how === 'script') await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById('fr')));
    if (how === 'click') await page.click('#reset');
    R['B02_control_' + how] = await snap(page);
    await page.close();
  }
  // B03: reset, then an input event in the same task
  {
    const page = await fresh();
    await page.fill('#text', 'edit');
    const right = await page.evaluate(() => {
      const f = document.getElementById('fr'), t = document.getElementById('text');
      HTMLFormElement.prototype.reset.call(f);
      t.value = 'last'; t.dispatchEvent(new Event('input', { bubbles: true }));
      S.flushSync();
      return { state: window.c.read().text, dom: t.value };
    });
    const later = await snap(page);
    R.B03 = { right, later };
    await page.close();
  }
}
await browser.close();
console.log(JSON.stringify(results));
