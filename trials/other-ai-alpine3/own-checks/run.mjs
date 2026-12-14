// My own checks of the Alpine 3.17.6 ledger's hit rows (Chrome via playwright-core).
// Every case runs on a fresh page with the alpinejs build from npm.
import { createRequire } from 'node:module';
const require = createRequire('/tmp/htmx-work/repo/package.json');
const { chromium } = require('playwright-core');
const ALPINE = {
  min: '/tmp/alpine-check/node_modules/alpinejs/dist/cdn.min.js',
  full: '/tmp/alpine-check/node_modules/alpinejs/dist/cdn.js',
};
const only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const results = {};
for (const build of ['min', 'full']) {
  const R = (results[build] = {});
  const fresh = async (body) => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.message).slice(0, 110)));
    page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 110)); });
    await page.setContent('<!doctype html><html><body>' + body + '</body></html>');
    await page.addScriptTag({ path: ALPINE[build] });
    await page.waitForTimeout(60);
    return { page, errors };
  };
  const data = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(Alpine.$data(document.getElementById(id)))), id);
  const cases = {};

  // Q1 (M10, R11, R12): submit while a throttled / debounced model update is pending
  cases.Q1 = async () => {
    const out = {};
    for (const mod of ['', '.blur', '.debounce.500ms', '.throttle.500ms']) {
      const { page } = await fresh(`<form id="f" x-data="{ s: '', sent: null }" @submit.prevent="sent = s; window.fd = new FormData($el).get('s')"><input id="i" name="s" x-model${mod}="s"></form>`);
      await page.focus('#i');
      await page.keyboard.type('AB', { delay: 20 });
      await page.keyboard.press('Enter');
      const sent = (await data(page, 'f')).sent;
      const fd = await page.evaluate(() => window.fd);
      await page.waitForTimeout(800);
      const later = (await data(page, 'f')).s;
      let afterC = null;
      if (mod.includes('throttle')) { await page.keyboard.type('C'); await page.waitForTimeout(50); afterC = (await data(page, 'f')).s; }
      out[mod || 'plain'] = { handlerRead: sent, formData: fd, modelLater: later, afterTypingC: afterC };
      await page.close();
    }
    return out;
  };

  // Q2 (M11, E11): element removed while a debounced write / handler is pending
  cases.Q2 = async () => {
    const { page } = await fresh(`<div id="c" x-data="{ open: true, s: 'first' }"><template x-if="open"><input id="i" x-model.debounce.600ms="s"></template><button id="b" @click="open=false; s='saved'">ok</button><output id="o" x-text="s"></output></div>`);
    await page.fill('#i', 'old');
    await page.click('#b');
    const snap = () => page.evaluate(() => ({ inputs: document.querySelectorAll('#c input').length, out: document.getElementById('o').textContent }));
    const right = await snap();
    await page.waitForTimeout(900);
    const later = await snap();
    await page.close();
    // E11 / E12: debounced listener on a removed element
    const p2 = await fresh(`<div id="c" x-data="{ open: true, n: 0 }"><template x-if="open"><button id="t" @ping.debounce.300ms="n++">x</button></template></div>`);
    const e = await p2.page.evaluate(async () => {
      const t = document.getElementById('t'); const d = Alpine.$data(document.getElementById('c'));
      t.dispatchEvent(new Event('ping')); d.open = false;
      await new Promise((r) => setTimeout(r, 500));
      const afterPending = d.n;
      t.dispatchEvent(new Event('ping'));
      await new Promise((r) => setTimeout(r, 500));
      return { connected: t.isConnected, afterPending, afterNewEventOnRemoved: d.n };
    });
    await p2.page.close();
    return { model: { right, later }, listener: e };
  };

  // Q3 (A01): overlapping async x-text evaluations finishing out of order
  cases.Q3 = async () => {
    const { page } = await fresh(`<script>window.pend = {}</script><div id="c" x-data="{ q: 'A', lookup(q) { return new Promise((res) => { window.pend[q] = res }) } }"><span id="o" x-text="await lookup(q)"></span></div>`);
    const r = await page.evaluate(async () => {
      const tick = () => new Promise((r) => setTimeout(r, 30));
      const d = Alpine.$data(document.getElementById('c')); const o = document.getElementById('o');
      d.q = 'B'; await tick();
      window.pend.B('result-B'); await tick(); const afterB = o.textContent;
      window.pend.A('result-A'); await tick(); const afterA = o.textContent;
      return { q: d.q, afterB, afterA };
    });
    await page.close();
    return r;
  };

  // Q4 (A03, R07): failure of the same async method, called as `await f()` vs `f`
  cases.Q4 = async () => {
    const { page, errors } = await fresh(`<div id="c" x-data="{ n: 0, async lookup() { if (this.n > 0) throw new Error('boom'); return 'ok' } }"><span id="a" x-text="await lookup()"></span><span id="b" x-text="lookup"></span></div>`);
    const r = await page.evaluate(async () => {
      const tick = () => new Promise((r) => setTimeout(r, 50));
      const g = (id) => document.getElementById(id).textContent;
      await tick(); const before = [g('a'), g('b')];
      Alpine.$data(document.getElementById('c')).n = 1; await tick();
      return { before, after: [g('a'), g('b')] };
    });
    await page.close();
    return { ...r, errors: errors.length };
  };

  // Q5 (A08, A10): $nextTick callback throws
  cases.Q5 = async () => {
    const { page, errors } = await fresh(`<div id="c" x-data="{}"></div>`);
    const r = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const st = { control: 'pending', thrower: 'pending', sameTickAfter: 'pending', later: 'pending' };
      Alpine.nextTick(() => {}).then(() => (st.control = 'ok'));
      await sleep(100);
      Alpine.nextTick(() => { throw new Error('tick') }).then(() => (st.thrower = 'ok'), () => (st.thrower = 'rejected'));
      Alpine.nextTick(() => {}).then(() => (st.sameTickAfter = 'ok'));
      await sleep(300);
      const mid = { ...st };
      Alpine.nextTick(() => {}).then(() => (st.later = 'ok'));
      await sleep(300);
      return { mid, end: st };
    });
    await page.close();
    return { ...r, errors };
  };

  // Q6 (W03, R09, W04): deep $watch on a value that cannot be cloned
  cases.Q6 = async () => {
    const body = (init) => `<div id="a" x-data="{ o: { n: 0 }, hits: 0, init() { ${init} } }"><span id="ao" x-text="o.n"></span></div><div id="b" x-data="{ n: 1 }"><span id="bo" x-text="n"></span></div>`;
    const steps = async (page, script) => page.evaluate(script);
    // R09: the cycle appears in a later update
    const p1 = await fresh(body(`this.$watch('o', () => { window.hits = (window.hits || 0) + 1 })`));
    const later = await steps(p1.page, async () => {
      const tick = () => new Promise((r) => setTimeout(r, 40));
      const a = Alpine.$data(document.getElementById('a')), b = Alpine.$data(document.getElementById('b'));
      const g = (id) => document.getElementById(id).textContent;
      a.o.n = 1; await tick(); const ok = { ao: g('ao'), hits: window.hits };
      a.o.self = a.o; await tick();
      delete a.o.self; a.o.n = 2; b.n = 2; await tick(); b.n = 3; await tick();
      return { ok, after: { aState: a.o.n, ao: g('ao'), hits: window.hits, bState: b.n, bo: g('bo') } };
    });
    await p1.page.close();
    // W03: the cycle exists at registration
    const p2 = await fresh(body(`this.o.self = this.o; this.$watch('o', () => { window.hits = (window.hits || 0) + 1 })`));
    const atStart = await steps(p2.page, async () => {
      const tick = () => new Promise((r) => setTimeout(r, 40));
      const a = Alpine.$data(document.getElementById('a')), b = Alpine.$data(document.getElementById('b'));
      const g = (id) => document.getElementById(id).textContent;
      delete a.o.self; a.o.n = 2; b.n = 2; await tick();
      return { aState: a.o.n, ao: g('ao'), hits: window.hits || 0, bState: b.n, bo: g('bo') };
    });
    await p2.page.close();
    // W04: the user's watch callback throws
    const p3 = await fresh(body(`this.$watch('o', () => { window.hits = (window.hits || 0) + 1; throw new Error('cb') })`));
    const cbThrows = await steps(p3.page, async () => {
      const tick = () => new Promise((r) => setTimeout(r, 40));
      const a = Alpine.$data(document.getElementById('a')), b = Alpine.$data(document.getElementById('b'));
      const g = (id) => document.getElementById(id).textContent;
      a.o.n = 1; await tick(); a.o.n = 2; b.n = 2; await tick(); b.n = 3; await tick();
      return { aState: a.o.n, ao: g('ao'), hits: window.hits, bState: b.n, bo: g('bo') };
    });
    await p3.page.close();
    return { cycleInLaterUpdate: later, errors1: p1.errors.slice(0, 2), cycleAtRegistration: atStart, errors2: p2.errors.slice(0, 2), callbackThrows: cbThrows };
  };

  // Q7 (M16, M17): the selected option is removed, then added back
  cases.Q7 = async () => {
    const { page } = await fresh(`<form id="f" x-data="{ opts: ['a','b','c'], sel: 'b' }"><select id="s" name="sel" x-model="sel"><template x-for="o in opts" :key="o"><option :value="o" x-text="o"></option></template></select></form>`);
    const r = await page.evaluate(async () => {
      const tick = () => new Promise((r) => setTimeout(r, 50));
      const d = Alpine.$data(document.getElementById('f')); const s = document.getElementById('s');
      const snap = () => ({ model: d.sel, select: s.value, formData: new FormData(document.getElementById('f')).get('sel') });
      await tick(); const start = snap();
      d.opts = ['a', 'c']; await tick(); const removed = snap();
      d.opts = ['a', 'b', 'c']; await tick(); const readded = snap();
      return { start, removed, readded };
    });
    await page.close();
    return r;
  };

  // Q8 (M13): a cancelled form reset still writes the pending input value into the model
  cases.Q8 = async () => {
    const out = {};
    for (const cancel of [true, false]) {
      const { page } = await fresh(`<form id="f" x-data="{ s: 'init' }" ${cancel ? '@reset.prevent' : ''}><input id="i" x-model.enter="s"><input type="reset" id="r"></form>`);
      await page.fill('#i', 'abc');
      const beforeReset = (await data(page, 'f')).s;
      await page.click('#r');
      await page.waitForTimeout(100);
      out[cancel ? 'cancelled' : 'notCancelled'] = { beforeReset, model: (await data(page, 'f')).s, input: await page.inputValue('#i') };
      await page.close();
    }
    return out;
  };

  // Q9 (R08): async x-for expression whose parent is removed while it is pending
  cases.Q9 = async () => {
    const { page, errors } = await fresh(`<div id="c" x-data="{ open: true, load() { return new Promise((r) => { window.res = r }) } }"><template x-if="open"><ul id="u"><template x-for="item in await load()"><li x-text="item"></li></template></ul></template></div>`);
    const r = await page.evaluate(async () => {
      const tick = () => new Promise((r) => setTimeout(r, 50));
      Alpine.$data(document.getElementById('c')).open = false; await tick();
      window.res(['x', 'y']); await tick();
      return { lists: document.querySelectorAll('#c ul').length, items: document.querySelectorAll('li').length };
    });
    await page.close();
    return { ...r, errors: errors.slice(0, 2) };
  };

  // Q10 (E07) and T1 (E05, E06): .outside visibility checks
  cases.Q10_T1 = async () => {
    const mk = (attrs) => `<div id="c" x-data="{ show: true, n: 0 }"><div id="box" ${attrs} style="width:50px;height:50px">box</div><button id="out">outside</button></div>`;
    const out = {};
    { // debounced: hidden between the click and the run
      const { page } = await fresh(mk(`x-show="show" @click.outside.debounce.300ms="n++"`));
      await page.click('#out');
      await page.evaluate(() => { Alpine.$data(document.getElementById('c')).show = false; });
      await page.waitForTimeout(500);
      out.debounced_hiddenBeforeRun = (await data(page, 'c')).n;
      await page.click('#out'); await page.waitForTimeout(500);
      out.debounced_clickWhileHidden = (await data(page, 'c')).n;
      await page.close();
    }
    { // x-show hidden
      const { page } = await fresh(mk(`x-show="show" @click.outside="n++"`));
      await page.evaluate(() => { Alpine.$data(document.getElementById('c')).show = false; });
      await page.waitForTimeout(50); await page.click('#out');
      out.xShowHidden = (await data(page, 'c')).n;
      await page.close();
    }
    { // visibility:hidden
      const { page } = await fresh(`<div id="c" x-data="{ n: 0 }"><div id="box" @click.outside="n++" style="width:50px;height:50px;visibility:hidden">box</div><button id="out">outside</button></div>`);
      await page.click('#out');
      out.visibilityHidden = (await data(page, 'c')).n;
      await page.close();
    }
    return out;
  };

  // Q11 (A06): x-effect reads a value for the first time after an await
  cases.Q11 = async () => {
    const { page } = await fresh(`<div id="c" x-data="{ a: 1, b: 1 }" x-effect="a; await Promise.resolve(); window.seen = b; window.runs = (window.runs || 0) + 1"></div>`);
    const r = await page.evaluate(async () => {
      const tick = () => new Promise((r) => setTimeout(r, 50));
      const d = Alpine.$data(document.getElementById('c'));
      await tick(); const start = { runs: window.runs, seen: window.seen };
      d.b = 2; await tick(); const afterB = { runs: window.runs, seen: window.seen };
      d.a = 2; await tick(); const afterA = { runs: window.runs, seen: window.seen };
      return { start, afterB, afterA };
    });
    await page.close();
    return r;
  };

  // Q12 (R06): multiple select, option with an explicit empty value
  cases.Q12 = async () => {
    const { page } = await fresh(`<form id="f" x-data="{ sel: [] }"><select id="s" name="sel" multiple x-model="sel"><option value="">None</option><option value="x">X</option></select></form>`);
    await page.selectOption('#s', [{ index: 0 }]);
    await page.waitForTimeout(60);
    const r = await page.evaluate(() => ({ model: [...Alpine.$data(document.getElementById('f')).sel], selected: [...document.getElementById('s').selectedOptions].map((o) => o.text), formData: new FormData(document.getElementById('f')).getAll('sel') }));
    await page.close();
    return r;
  };

  // X1 (E02) and X2 (E10): re-entrant dispatch under .once and .throttle
  cases.X1_X2 = async () => {
    const out = {};
    for (const mod of ['once', 'throttle.500ms']) {
      for (const reenter of [true, false]) {
        const { page } = await fresh(`<div id="c" x-data="{ n: 0 }"><button id="b" @ping.${mod}="n++; ${reenter ? "if (n === 1) $el.dispatchEvent(new Event('ping'))" : ''}"></button></div>`);
        const n = await page.evaluate(() => { const b = document.getElementById('b'); b.dispatchEvent(new Event('ping')); b.dispatchEvent(new Event('ping')); return Alpine.$data(document.getElementById('c')).n; });
        out[mod + (reenter ? '_reentrant' : '_sequential')] = n;
        await page.close();
      }
    }
    return out;
  };

  // X3 (R01, R02): select with .boolean and 1/0 options
  cases.X3 = async () => {
    const out = {};
    for (const [label, yes, no] of [['oneZero', '1', '0'], ['trueFalse', 'true', 'false']]) {
      const { page } = await fresh(`<form id="f" x-data="{ enabled: true }"><select id="s" name="enabled" x-model.boolean="enabled"><option value="${yes}">yes</option><option value="${no}">no</option></select></form>`);
      await page.selectOption('#s', no);
      await page.waitForTimeout(60);
      const snap = () => page.evaluate(() => ({ model: Alpine.$data(document.getElementById('f')).enabled, select: document.getElementById('s').value, formData: new FormData(document.getElementById('f')).get('enabled') }));
      const userPicksNo = await snap();
      await page.evaluate(() => { const d = Alpine.$data(document.getElementById('f')); d.enabled = true; });
      await page.waitForTimeout(60);
      await page.evaluate(() => { Alpine.$data(document.getElementById('f')).enabled = false; });
      await page.waitForTimeout(60);
      out[label] = { userPicksNo, modelSetFalse: await snap() };
      await page.close();
    }
    return out;
  };

  // X4 (R03): checkbox array with .boolean
  cases.X4 = async () => {
    const out = {};
    for (const [label, yes, no] of [['trueFalse', 'true', 'false'], ['oneZero', '1', '0']]) {
      const { page } = await fresh(`<div id="c" x-data="{ arr: [] }"><input type="checkbox" id="t" value="${yes}" x-model.boolean="arr"><input type="checkbox" id="f" value="${no}" x-model.boolean="arr"></div>`);
      const snap = () => page.evaluate(() => ({ arr: [...Alpine.$data(document.getElementById('c')).arr], yesChecked: document.getElementById('t').checked, noChecked: document.getElementById('f').checked }));
      await page.click('#f'); await page.waitForTimeout(60); const afterNo = await snap();
      await page.click('#t'); await page.waitForTimeout(60); const afterYes = await snap();
      out[label] = { afterNo, afterYes };
      await page.close();
    }
    return out;
  };

  // T2 (A05): async x-init on the parent vs the child's initialisation
  cases.T2 = async () => {
    const { page } = await fresh(`<div id="p" x-data="{ items: [] }" x-init="items = await Promise.resolve(['a','b'])"><div id="ch" x-data="{ seen: null }" x-init="seen = items.length"></div></div>`);
    await page.waitForTimeout(60);
    const r = { childSawLength: (await data(page, 'ch')).seen, parentLater: (await data(page, 'p')).items.length };
    await page.close();
    return r;
  };

  for (const [name, fn] of Object.entries(cases)) {
    if (only.length && !only.includes(name)) continue;
    try { R[name] = await fn(); } catch (e) { R[name] = { probeError: String(e.message).slice(0, 200) }; }
  }
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
