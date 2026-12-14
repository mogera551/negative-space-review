// 試行 7 の確認用、2 本目。probe1 のうち、ルートの本体の中で書き込みや flush をしていたために
// REACTIVE_WRITE_IN_OWNED_SCOPE で止まった行と、前の行の残りに巻き込まれた行をやり直す。
// 作るのはルートの中、書き込みと flush はルートの外。
import { writeFileSync } from "node:fs";
import {
  action, createEffect, createMemo, createRenderEffect, createRoot, createSignal,
  createTrackedEffect, createErrorBoundary, flush, isPending, onCleanup, onFlush, onSettled,
  resetErrorHalt, until, untrack
} from "../../src/index.js";

const out: Record<string, any> = {};
let logs: string[] = [];
const orig = { warn: console.warn, error: console.error, info: console.info, log: console.log };
const cap = (...a: any[]) => { logs.push(String(a[0]).slice(0, 100)); };
const codes = () => [...new Set(logs.map(l => (l.match(/^\[([A-Z_]+)\]/) || [])[1] || l.slice(0, 70)))];
const tick = () => new Promise<void>(r => setTimeout(r, 0));
const deferred = () => { let res: any, rej: any; const p = new Promise<any>((a, b) => { res = a; rej = b; }); p.catch(() => {}); return { p, res, rej }; };
const mk = <T,>(fn: () => T): [T, () => void] => { let d!: () => void; const r = createRoot(dd => { d = dd; return fn(); }); return [r, d]; };
const T = (f: () => any) => { try { return f(); } catch (e: any) { return "throw " + (e?.name || "") + ": " + String(e?.message).slice(0, 90); } };
const F = () => T(() => { flush(); return "ok"; });

beforeEach(() => { console.warn = cap; console.error = cap; console.info = cap; try { resetErrorHalt(); flush(); } catch {} try { resetErrorHalt(); } catch {} logs = []; });
afterEach(() => { try { flush(); } catch {} try { resetErrorHalt(); } catch {} Object.assign(console, orig); });
afterAll(() => { writeFileSync(process.env.PROBE_OUT || "/tmp/solid-work/probe2.json", JSON.stringify(out, null, 1)); });

function P(id: string, fn: () => any) {
  it(id, async () => {
    let r: any;
    try { r = await fn(); } catch (e: any) { r = { THROWN: (e?.name || "") + ": " + String(e?.message).slice(0, 140) }; }
    try { flush(); } catch (e: any) { r = { r, FLUSH_THROWN: String(e?.message).slice(0, 100) }; }
    out[id] = JSON.parse(JSON.stringify({ r, diag: codes() })); // その時点の写し。後から配列に足された分を入れない
  });
}

// 書き込みの場所ごとの扱い(F-05、W-34、V-19 の周辺)
P("F-05", () => {
  const st: any = {};
  const w = (k: string, f: () => void) => { try { f(); st[k] = "ok"; } catch (e: any) { st[k] = "throw " + String(e.message).slice(0, 44); } };
  const [h] = mk(() => {
    const [c, setC] = createSignal(0); const [o, setO] = createSignal(0);
    createEffect(() => c(), v => { w("effectCallback", () => setO(v + 10)); });
    createRenderEffect(() => c(), v => { w("renderEffectCallback", () => setO(v + 20)); });
    createTrackedEffect(() => { c(); w("trackedEffect", () => setO(30)); });
    onSettled(() => { w("onSettled", () => setO(40)); });
    createEffect(() => { c(); w("effectCompute", () => setO(50)); return 0; }, () => {});
    return { c, setC, o };
  });
  const f1 = F(); const o1 = T(() => h.o()); return { st, f1, o1 };
});
P("F-09", () => { const st: any = {}; mk(() => { const [c] = createSignal(0); createMemo(() => { c(); st.inMemo = T(() => { flush(); return "ok"; }); return 0; }); createEffect(() => c(), () => { st.inEffect = T(() => { flush(); return "ok"; }); }); }); const f = F(); return { st, f }; });
P("F-13", async () => { let ran = 0; mk(() => { createMemo(() => { onFlush(() => { ran++; }); return 0; }); }); flush(); await tick(); return { ran }; });
P("F-18a", () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), () => { runs++; return "str" as any; }); return { setC }; }); const f1 = F(); h.setC(1); const f2 = F(); return { runs, f1, f2 }; });
P("F-18b", async () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), (async () => { runs++; }) as any); return { setC }; }); const f1 = F(); h.setC(1); const f2 = F(); await tick(); return { runs, f1, f2 }; });
P("F-27", () => { const seen: number[] = []; let atCreate: number[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createRenderEffect(() => c(), v => { seen.push(v); }); atCreate = [...seen]; return { setC }; }); const afterRoot = [...seen]; flush(); const afterFlush = [...seen]; h.setC(1); const afterSet = [...seen]; flush(); return { atCreate, afterRoot, afterFlush, afterSet, afterFlush2: [...seen] }; });
P("F-27b", () => { const seen: number[] = []; let atCreate: number[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { seen.push(v); }); atCreate = [...seen]; return { setC }; }); const afterRoot = [...seen]; flush(); return { atCreate, afterRoot, afterFlush: [...seen] }; });
P("F-28", () => { let other = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => { if (c() === 1) throw new Error("boom"); return c(); }, () => {}); createEffect(() => c(), () => { other++; }); return { c, setC }; }); const f0 = F(); h.setC(1); const f1 = F(); const o1 = other; h.setC(2); const f2 = F(); return { f0, f1, o1, f2, otherRuns: other, c: T(() => h.c()) }; });
P("F-28b", () => { let other = 0; const seen: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createErrorBoundary(() => { createEffect(() => { if (c() === 1) throw new Error("boom"); return c(); }, () => {}); createRenderEffect(() => c(), v => { seen.push("r" + v); }); return "content"; }, (e: any) => { seen.push("fallback"); return "fb"; }); createEffect(() => c(), () => { other++; }); return { c, setC }; }); const f0 = F(); h.setC(1); const f1 = F(); h.setC(2); const f2 = F(); return { f0, f1, f2, otherRuns: other, seen }; });
P("F-29", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => { if (c() === 1) throw new Error("boom"); return c(); }, { effect: (v: any) => { log.push("e" + v); return () => { log.push("cleanup" + v); }; }, error: (e: any, cleanup: any) => { log.push("errArm(cleanup:" + typeof cleanup + ")"); } }); return { setC }; }); const f0 = F(); h.setC(1); const f1 = F(); h.setC(2); const f2 = F(); return { log, f0, f1, f2 }; });
P("F-30", () => { const log: string[] = []; let other = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), { effect: (v: any) => { if (v === 1) throw new Error("boom"); log.push("e" + v); }, error: () => { log.push("errArm"); } }); createEffect(() => c(), () => { other++; }); return { setC }; }); const f0 = F(); h.setC(1); const f1 = F(); const o1 = other; h.setC(2); const f2 = F(); return { log, f0, f1, o1, f2, otherRuns: other }; });
P("F-34", () => { let cl = 0; let call = "none"; const [h, d] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), () => { try { onCleanup(() => { cl++; }); call = "ok"; } catch (e: any) { call = "throw " + e.message.slice(0, 60); } }); return { setC }; }); const f0 = F(); h.setC(1); const f1 = F(); const afterRerun = cl; d(); return { call, f0, f1, afterRerun, afterDispose: cl }; });
P("F-50", () => { const [h] = mk(() => { const [t, setT] = createSignal(0); let v: any, setV: any; const create = T(() => { [v, setV] = createSignal(() => { if (t() === 0) throw new Error("boom"); return t(); }); return "ok"; }); return { v, setV, setT, create }; }); const read1 = h.v ? T(() => h.v()) : "n/a"; const set1 = h.setV ? T(() => { h.setV(9); return "ok"; }) : "n/a"; const f1 = F(); const read2 = h.v ? T(() => h.v()) : "n/a"; h.setT(3); const f2 = F(); const read3 = h.v ? T(() => h.v()) : "n/a"; return { create: h.create, read1, set1, f1, read2, f2, read3 }; });
P("W-01", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { log.push("a" + v); if (v === 1) throw new Error("boom"); }); createEffect(() => c(), v => { log.push("b" + v); }); return { setC }; }); const f0 = F(); h.setC(1); const f1 = F(); h.setC(2); const f2 = F(); return { log, f0, f1, f2 }; });
P("W-01b", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createErrorBoundary(() => { createEffect(() => c(), v => { log.push("a" + v); if (v === 1) throw new Error("boom"); }); createRenderEffect(() => c(), v => { log.push("r" + v); }); return "content"; }, (e: any) => { log.push("fallback"); return "fb"; }); createEffect(() => c(), v => { log.push("b" + v); }); return { setC }; }); const f0 = F(); h.setC(1); const f1 = F(); h.setC(2); const f2 = F(); return { log, f0, f1, f2 }; });
P("W-02", () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { runs++; if (runs > 500) throw new Error("guard"); if (v < 5) setC(v + 1); }); return { c }; }); const f = F(); const r1 = runs; const c1 = T(() => h.c()); const f2 = F(); return { f, runsAfterOneFlush: r1, cAfterOneFlush: c1, f2, runs, c: T(() => h.c()) }; });
P("W-02b", () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { runs++; if (runs > 3000) throw new Error("guard3000"); setC(v + 1); }); return { c }; }); const f = F(); return { runs, f, c: T(() => h.c()) }; });
P("W-34", async () => { const ds: any[] = []; const [h] = mk(() => { const [id, setId] = createSignal(1); const m = createMemo(() => { id(); const d = deferred(); ds.push(d); return d.p; }, { loadingValue: "placeholder" } as any); createEffect(() => m(), () => {}); const p = () => T(() => isPending(m)); const ps: any = {}; createRenderEffect(() => isPending(m), v => { (ps.seen ||= []).push(v); }); return { setId, m, p, ps }; }); flush(); h.setId(2); flush(); const flightsAfterChange = ds.length; ds[ds.length - 1].res("B"); await tick(); flush(); h.setId(3); flush(); const seenBeforeLand = [...(h.ps.seen || [])]; ds[ds.length - 1].res("C"); await tick(); flush(); return { flightsAfterChange, seenBeforeLand, seenAll: h.ps.seen, value: T(() => h.m()), flights: ds.length }; });
P("T-01", () => { const st: any = {}; const [h] = mk(() => { const [c, setC] = createSignal(0, { ownedWrite: true }); createMemo(() => { setC(5); st.inside = untrack(c); return 0; }); st.afterMemo = untrack(c); return { c }; }); const beforeFlush = T(() => h.c()); const f = F(); return { st, beforeFlush, f, afterFlush: T(() => h.c()) }; });
P("T-04", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), () => { log.push("A"); }); createEffect(() => c(), () => { log.push("B"); }); createRenderEffect(() => c(), () => { log.push("R"); }); createEffect(() => c(), () => { log.push("C"); }); return { setC }; }); flush(); log.push("|"); h.setC(1); flush(); return { log: log.join("") }; });
P("T-06", () => { const [h] = mk(() => { const [src, setSrc] = createSignal(1); const [v, setV] = createSignal(() => src() * 10); return { v, setV, setSrc }; }); flush(); const initial = T(() => h.v()); (h.setV as any)(99); const beforeFlush = T(() => h.v()); flush(); const afterFlush = T(() => h.v()); h.setSrc(2); flush(); return { initial, beforeFlush, afterFlush, afterSourceChange: T(() => h.v()) }; });
P("T-08", () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), () => { runs++; }); return { setC }; }); flush(); const before = runs; h.setC(1); h.setC(0); flush(); return { before, after: runs }; });
P("S-21a", () => { const r = T(() => { mk(() => { createEffect(() => 1, { error: () => {} } as any); }); return "created"; }); return { r, f: F() }; });
P("S-21b", () => { const r = T(() => { mk(() => { createEffect(() => 1, 5 as any); }); return "created"; }); return { r, f: F() }; });
P("S-21c", () => { const r = T(() => { mk(() => { (createEffect as any)(() => 1); }); return "created"; }); return { r, f: F() }; });
P("S-11", async () => {
  const [c] = createSignal(0);
  const t = async (opt: any) => {
    const t0 = Date.now(); let p: any;
    try { p = until(() => c() > 0, opt); } catch (e: any) { return "sync throw " + String(e.message).slice(0, 50); }
    const r = await Promise.race([p.then(() => "res", (e: any) => "rej " + e.name), new Promise(r => setTimeout(() => r("pending@60ms"), 60))]);
    return r + " (" + (Date.now() - t0) + "ms)";
  };
  const ac = new AbortController(); ac.abort();
  return { none: await t(undefined), zero: await t({ timeout: 0 }), negative: await t({ timeout: -5 }), nan: await t({ timeout: NaN }), inf: await t({ timeout: Infinity }), aborted: await t({ signal: ac.signal }) };
});
// 追加: アクションを所有スコープの外から呼ぶ形での V-19(probe1 はルートの中で呼んでいた)
P("V-19", async () => { const [h] = mk(() => { const [n, setN] = createSignal(0); return { n, setN }; }); const a = action(function* () { h.setN(1); yield Promise.resolve(); h.setN(2); return "done"; }); const r = await a(); flush(); return { r, n: T(() => h.n()) }; });
