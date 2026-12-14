// My own browser checks (Chrome via playwright-core). Each case runs on a fresh page.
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
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') errors.push(m.type() + ': ' + m.text().slice(0, 120)); });
    await page.setContent('<!doctype html><html><body><div id="app"></div></body></html>');
    await page.addScriptTag({ path: here + `bundle.${mode}.js` });
    return { page, errors };
  };
  // B04: number input emptied
  {
    const { page } = await fresh();
    await page.evaluate(() => { window.c = S.mount(S.Num, { target: document.getElementById('app') }); S.flushSync(); });
    await page.fill('#a', '');                       // clear with the user-level API
    await page.focus('#b'); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); // clear by keys
    const afterClear = await page.evaluate(() => { S.flushSync(); return window.c.read(); });
    await page.focus('#a'); await page.keyboard.type('12');
    const afterType = await page.evaluate(() => { S.flushSync(); return window.c.read(); });
    R.B04 = { afterClear, afterType };
    await page.close();
  }
  // B14: select with defaultValue, initial binding null / undefined; and `selected` attribute with null
  {
    const { page, errors } = await fresh();
    R.B14 = await page.evaluate(() => {
      const c = S.mount(S.Sel, { target: document.getElementById('app') }); S.flushSync();
      const q = (id) => { const s = document.getElementById(id); return { selectedIndex: s.selectedIndex, value: s.value, defaultValue: s.defaultValue }; };
      const fd = [...new FormData(document.getElementById('fs')).entries()];
      return { state: c.read(), sn_null: q('sn'), su_undefined: q('su'), sm_selectedAttr_null: q('sm'), formData: fd };
    });
    R.B14.errors = errors;
    await page.close();
  }
  // B07 / B10 / B11 / B01: reset by a real click on the reset button
  {
    const { page } = await fresh();
    await page.evaluate(() => { window.c = S.mount(S.Reset, { target: document.getElementById('app') }); S.flushSync(); });
    const snap = () => page.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 50)); S.flushSync();
      const g = (id) => document.getElementById(id);
      return { state: window.c.read(), dom: { range: g('range').value, ca: g('ca').checked, cb: g('cb').checked, ra: g('ra').checked, rb: g('rb').checked, text: g('text').value },
        formData: [...new FormData(g('fr')).entries()].map((e) => e.join('=')) };
    });
    const initial = await snap();
    await page.fill('#text', 'edited');
    await page.click('#reset');
    const afterReset = await snap();
    await page.click('#reset');
    const afterReset2 = await snap();
    R.reset = { initial, afterReset, afterReset2 };
    await page.close();
  }
  // M07: an easing function throws; can an unrelated Tween still finish?
  for (const withBad of [false, true]) {
    const { page, errors } = await fresh();
    const r = await page.evaluate(async (withBad) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      let badState = 'none';
      if (withBad) {
        const bad = new S.Tween(0, { duration: 100, easing: () => { throw new Error('ease'); } });
        badState = 'pending'; bad.set(10).then(() => (badState = 'ok'), () => (badState = 'rejected'));
        await sleep(200);
      }
      const good = new S.Tween(0, { duration: 60 }); let st = 'pending';
      good.set(12).then(() => (st = 'ok'));
      await sleep(500);
      const spring = new S.Spring(0); let st2 = 'pending';
      spring.set(5).then(() => (st2 = 'ok'), () => (st2 = 'rejected'));
      await sleep(1500);
      return { badState, good: [good.current, good.target, st], spring: [Math.round(spring.current * 100) / 100, spring.target, st2] };
    }, withBad);
    R[withBad ? 'M07_afterThrow' : 'M07_control'] = { ...r, errors };
    await page.close();
  }
  // M04: in progress -> delayed set -> immediate set
  {
    const { page } = await fresh();
    R.M04 = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const t = new S.Tween(0, { duration: 300 });
      t.set(10); await sleep(60);
      t.set(20, { delay: 2000, duration: 100 });
      await t.set(30, { duration: 0 });
      const right = [t.current, t.target];
      await sleep(600);
      const later = [t.current, t.target];
      await sleep(2500);
      const muchLater = [t.current, t.target];
      return { right, later, muchLater };
    });
    await page.close();
  }
  // M06: duration NaN
  {
    const { page } = await fresh();
    R.M06 = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const t = new S.Tween(0, { duration: NaN }); let st = 'pending';
      t.set(10).then(() => (st = 'ok'));
      await sleep(600);
      return { current: String(t.current), target: t.target, st };
    });
    await page.close();
  }
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
