// Extra checks of my own: how far the stalled update queue reaches (Q6), and two timing-format rows (E14, E15).
import { createRequire } from 'node:module';
const require = createRequire('/tmp/htmx-work/repo/package.json');
const { chromium } = require('playwright-core');
const ALPINE = '/tmp/alpine-check/node_modules/alpinejs/dist/cdn.min.js';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const fresh = async (body) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.message).slice(0, 80)));
  await page.setContent('<!doctype html><html><body>' + body + '</body></html>');
  await page.addScriptTag({ path: ALPINE });
  await page.waitForTimeout(60);
  return { page, errors };
};
const R = {};
{
  const { page, errors } = await fresh(`<div id="a" x-data="{ o: { n: 0 }, init() { this.$watch('o', () => {}) } }"><span id="ao" x-text="o.n"></span></div>
    <div id="b" x-data="{ n: 1, open: false }"><span id="bo" x-text="n"></span><button id="inc" @click="n++">+</button><p id="sh" x-show="open">shown</p><input id="bi" x-model="n"></div><div id="slot"></div>`);
  R.Q6_reach = await page.evaluate(async () => {
    const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
    const a = Alpine.$data(document.getElementById('a')), b = Alpine.$data(document.getElementById('b'));
    const g = (id) => document.getElementById(id).textContent;
    a.o.self = a.o; await tick();                    // the watch effect throws inside the queue flush
    delete a.o.self; await tick();
    for (let i = 0; i < 100; i++) { b.n++; await Promise.resolve(); }
    await tick(200);
    document.getElementById('inc').click(); await tick();
    b.open = true; await tick();
    const stalled = { bState: b.n, bText: g('bo'), bInput: document.getElementById('bi').value, xShowVisible: document.getElementById('sh').style.display !== 'none' };
    // a component created after the stall
    document.getElementById('slot').innerHTML = '<div id="n" x-data="{ k: 5 }"><span id="no" x-text="k"></span></div>';
    await tick(100);
    const firstRender = g('no');
    Alpine.$data(document.getElementById('n')).k = 6; await tick(100);
    return { stalled, newComponent: { firstRender, state: Alpine.$data(document.getElementById('n')).k, textAfterUpdate: g('no') } };
  });
  R.Q6_reach.errors = errors.length;
  await page.close();
}
for (const [label, mod] of [['E14_2147483648ms', 'debounce.2147483648ms'], ['E15_1s', 'debounce.1s'], ['control_500ms', 'debounce.500ms']]) {
  const { page } = await fresh(`<div id="c" x-data="{ n: 0 }"><button id="b" @ping.${mod}="n++; window.firedAt = performance.now()"></button></div>`);
  R[label] = await page.evaluate(async () => {
    const t0 = performance.now();
    document.getElementById('b').dispatchEvent(new Event('ping'));
    await new Promise((r) => setTimeout(r, 1300));
    return { n: Alpine.$data(document.getElementById('c')).n, firedAfterMs: window.firedAt ? Math.round(window.firedAt - t0) : null };
  });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(R));
