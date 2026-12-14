// My own checks of the store claims (svelte@5.61.0). Written independently of the uploaded scripts.
import { writable, derived, get, readable } from 'svelte/store';
const out = {};
// S01: A unsubscribes B while the store is delivering a set
{
  const s = writable('init'); const log = []; let unsubB;
  s.subscribe(v => { log.push('A:' + v); if (v === 'x') { unsubB(); log.push('A unsubscribed B'); } });
  unsubB = s.subscribe(v => log.push('B:' + v));
  s.set('x'); s.set('y');
  out.S01 = log;
}
// S01 variant: B subscribed first, then A unsubscribes B (order of subscribers reversed)
{
  const s = writable('init'); const log = []; let unsubB;
  unsubB = s.subscribe(v => log.push('B:' + v));
  s.subscribe(v => { log.push('A:' + v); if (v === 'x') { unsubB(); log.push('A unsubscribed B'); } });
  s.set('x'); s.set('y');
  out.S01_reverse = log;
}
// S02: unsubscribe before set
{
  const s = writable(0); const log = [];
  const off = s.subscribe(v => log.push(v)); off(); s.set(1);
  out.S02 = log;
}
// S11: first synchronous call throws -> caller never gets the unsubscribe function
{
  const s = writable(0); const log = []; let threw = null;
  try { s.subscribe(v => { log.push(v); if (v === 0) throw new Error('first'); }); } catch (e) { threw = e.message; }
  s.set(1); s.set(2);
  out.S11 = { threw, log };
}
// S12: start throws on the first subscribe
{
  let starts = 0; const log = [];
  const s = writable(0, (set) => { starts++; if (starts === 1) throw new Error('start'); set(1); });
  let threw = null;
  try { s.subscribe(v => log.push('first:' + v)); } catch (e) { threw = e.message; }
  let threw2 = null;
  try { s.subscribe(v => log.push('second:' + v)); } catch (e) { threw2 = e.message; }
  out.S12 = { starts, threw, threw2, log, value: get(s) };
}
// S16/S17 and a sweep of N around 32
{
  const sweep = {};
  for (const n of [2, 31, 32, 33, 34, 64, 65]) {
    const root = writable(0);
    const mids = Array.from({ length: n }, () => derived(root, x => x));
    const seen = [];
    const off = derived(mids, vals => vals.reduce((a, b) => a + b, 0)).subscribe(v => seen.push(v));
    root.set(1); root.set(2); off();
    sweep[n] = seen;
  }
  out.S16_S17 = sweep;
}
// S17 without a shared root: 33 independent writables, set one at a time (no diamond)
{
  const ws = Array.from({ length: 33 }, () => writable(0)); const seen = [];
  derived(ws, vals => vals.reduce((a, b) => a + b, 0)).subscribe(v => seen.push(v));
  ws[0].set(1); ws[32].set(1);
  out.S17_independent = seen;
}
// S18: derived with manual set, an older async result arrives after a newer one
{
  const src = writable('a'); const seen = []; const setters = {};
  derived(src, (v, set) => { setters[v] = set; }, 'none').subscribe(v => seen.push(v));
  src.set('b'); setters.b('result-b'); setters.a('result-a');
  out.S18 = seen;
}
// S09: same object reference set again
{
  const o = { n: 1 }; const s = writable(o); let calls = 0; s.subscribe(() => calls++); s.set(o);
  out.S09 = calls;
}
console.log(JSON.stringify(out, null, 1));
