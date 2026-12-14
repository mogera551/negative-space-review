// 試行 7 の確認用、3 本目。1 本目と 2 本目の結果から出た追加の確認。
import { writeFileSync } from "node:fs";
import {
  createEffect, createMemo, createRenderEffect, createRoot, createSignal, createErrorBoundary,
  flush, onCleanup, resetErrorHalt, until, untrack
} from "../../src/index.js";

const out: Record<string, any> = {};
let logs: string[] = [];
const orig = { warn: console.warn, error: console.error, info: console.info, log: console.log };
const cap = (...a: any[]) => { logs.push(String(a[0]).slice(0, 100)); };
const codes = () => [...new Set(logs.map(l => (l.match(/^\[([A-Z_]+)\]/) || [])[1] || l.slice(0, 70)))];
const tick = () => new Promise<void>(r => setTimeout(r, 0));
const mk = <T,>(fn: () => T): [T, () => void] => { let d!: () => void; const r = createRoot(dd => { d = dd; return fn(); }); return [r, d]; };
const T = (f: () => any) => { try { return f(); } catch (e: any) { return "throw " + (e?.name || "") + ": " + String(e?.message).slice(0, 90); } };
const F = () => T(() => { flush(); return "ok"; });

beforeEach(() => { console.warn = cap; console.error = cap; console.info = cap; try { resetErrorHalt(); flush(); } catch {} try { resetErrorHalt(); } catch {} logs = []; });
afterEach(() => { try { flush(); } catch {} try { resetErrorHalt(); } catch {} Object.assign(console, orig); });
afterAll(() => { writeFileSync(process.env.PROBE_OUT || "/tmp/solid-work/probe3.json", JSON.stringify(out, null, 1)); });
function P(id: string, fn: () => any) {
  it(id, async () => {
    let r: any;
    try { r = await fn(); } catch (e: any) { r = { THROWN: (e?.name || "") + ": " + String(e?.message).slice(0, 140) }; }
    out[id] = JSON.parse(JSON.stringify({ r, diag: codes() }));
  });
}

// T-01: ownedWrite の信号を memo の中で書く。memo がいつ走るかも記録する
P("T-01", () => { const seq: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0, { ownedWrite: true }); createMemo(() => { seq.push("memo runs, c before=" + untrack(c)); setC(5); seq.push("c inside after set=" + untrack(c)); return 0; }); seq.push("after createMemo, c=" + untrack(c)); return { c }; }); seq.push("after root, c=" + T(() => h.c())); const f = F(); seq.push("after flush, c=" + T(() => h.c())); return { seq, f }; });
// S-11: until の timeout の端
P("S-11b", async () => {
  const [c] = createSignal(0);
  const t = async (ms: number) => { const t0 = Date.now(); const p = until(() => c() > 0, { timeout: ms }); const r = await Promise.race([p.then(() => "res", (e: any) => "rej " + e.name), new Promise(r => setTimeout(() => r("pending@80ms"), 80))]); return r + " (" + (Date.now() - t0) + "ms)"; };
  return { "2^31-1": await t(2 ** 31 - 1), "2^31": await t(2 ** 31), "30days": await t(30 * 24 * 3600 * 1000), "50ms": await t(50) };
});
// W-02c: 自分の源を書き続ける effect。組み込みの歯止めがあるか(自前の歯止めは 150,000 回)
P("W-02c", () => { let runs = 0; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { runs++; if (runs > 150000) throw new Error("guard150000"); setC(v + 1); }); return { c }; }); const t0 = Date.now(); const f = F(); return { runs, f, ms: Date.now() - t0 }; });
// 止まった後の書き込みと読み取り
P("F-28c", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); const [o, setO] = createSignal(0); createEffect(() => c(), v => { log.push("a" + v); if (v === 1) throw new Error("boom"); }); createEffect(() => o(), v => { log.push("o" + v); }); return { c, setC, o, setO }; }); const f0 = F(); h.setC(1); const f1 = F(); const w = T(() => { h.setO(7); return "no throw"; }); const f2 = F(); const reads = { c: T(() => h.c()), o: T(() => h.o()) }; return { log: [...log], f0, f1, writeAfterHalt: w, f2, reads }; });
// 止まるときに、同じ flush の残りの effect はどうなるか
P("W-01c", () => { const log: string[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { log.push("a" + v); if (v === 1) throw new Error("boom"); }); createEffect(() => c(), v => { log.push("b" + v); return () => { log.push("b cleanup" + v); }; }); return { setC }; }); F(); h.setC(1); const f1 = F(); return { log: [...log], f1 }; });
// microtask の flush(明示の flush なし)で effect が投げたとき、どこに出るか
P("W-01d", async () => { const log: string[] = []; const errs: string[] = []; const onU = (e: any) => { errs.push("uncaught: " + String(e?.message).slice(0, 40)); }; process.on("uncaughtException", onU); const [h] = mk(() => { const [c, setC] = createSignal(0); createEffect(() => c(), v => { log.push("a" + v); if (v === 1) throw new Error("boom-micro"); }); return { setC }; }); flush(); h.setC(1); await tick(); await tick(); process.off("uncaughtException", onU); return { log: [...log], errs }; });
// F-27: render effect の最初の実行の時期(単独)
P("F-27", () => { const seen: number[] = []; let atCreate: number[] = []; const [h] = mk(() => { const [c, setC] = createSignal(0); createRenderEffect(() => c(), v => { seen.push(v); }); atCreate = [...seen]; return { setC }; }); const afterRoot = [...seen]; flush(); const afterFlush = [...seen]; h.setC(1); const afterSet = [...seen]; flush(); return { atCreate, afterRoot, afterFlush, afterSet, afterFlush2: [...seen] }; });
// F-18c: 関数でない値を返す effect が境界の中にあるとき
P("F-18c", () => { const log: string[] = []; mk(() => { createErrorBoundary(() => { createEffect(() => 1, (async () => { log.push("ran"); }) as any); return "content"; }, (e: any) => { log.push("fallback: " + String(e()?.message ?? e).slice(0, 50)); return "fb"; }); }); const f = F(); return { log: [...log], f }; });
