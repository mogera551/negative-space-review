// 試行 7 の確認用、4 本目。台帳の外で気付いた 2 点の確認。
// (1) 所有スコープ(ルートやコンポーネントの本体)の中で flush() を呼ぶと、effect の後半がその owner の下で走るか。
// (2) ownedWrite の書き込みが、同じ計算の中の読み取りに見えるか(T-01 の続き)。
import { writeFileSync } from "node:fs";
import { createEffect, createMemo, createRoot, createSignal, flush, getOwner, onCleanup, resetErrorHalt, untrack } from "../../src/index.js";
const out: Record<string, any> = {};
let logs: string[] = [];
const orig = { warn: console.warn, error: console.error, info: console.info };
const cap = (...a: any[]) => { logs.push(String(a[0]).slice(0, 100)); };
const codes = () => [...new Set(logs.map(l => (l.match(/^\[([A-Z_]+)\]/) || [])[1] || l.slice(0, 70)))];
const T = (f: () => any) => { try { return f(); } catch (e: any) { return "throw " + String(e?.message).slice(0, 60); } };
beforeEach(() => { console.warn = cap; console.error = cap; console.info = cap; try { resetErrorHalt(); flush(); } catch {} try { resetErrorHalt(); } catch {} logs = []; });
afterEach(() => { try { flush(); } catch {} try { resetErrorHalt(); } catch {} Object.assign(console, orig); });
afterAll(() => { writeFileSync(process.env.PROBE_OUT || "/tmp/solid-work/probe4.json", JSON.stringify(out, null, 1)); });
function P(id: string, fn: () => any) { it(id, async () => { let r: any; try { r = await fn(); } catch (e: any) { r = { THROWN: String(e?.message).slice(0, 140) }; } out[id] = JSON.parse(JSON.stringify({ r, diag: codes() })); }); }

const scenario = (flushInside: boolean) => {
  const st: any = { cleanups: 0 };
  let rootOwner: any;
  const dispose = createRoot(d => {
    rootOwner = getOwner();
    const [c] = createSignal(0); const [, setO] = createSignal(0);
    createEffect(() => c(), () => {
      st.ownerInCallback = getOwner() === rootOwner ? "the root" : getOwner() ? "another owner" : "none";
      st.write = T(() => { setO(1); return "ok"; });
      st.onCleanup = T(() => { onCleanup(() => { st.cleanups++; }); return "ok"; });
    });
    if (flushInside) st.flush = T(() => { flush(); return "ok"; });
    return d;
  });
  if (!flushInside) st.flush = T(() => { flush(); return "ok"; });
  dispose(); st.cleanupsAfterDispose = st.cleanups;
  return st;
};
P("X-1 flush outside the root", () => scenario(false));
P("X-1 flush inside the root body", () => scenario(true));
P("X-1 flush inside a memo", () => { const st: any = {}; createRoot(() => { const [c] = createSignal(0); const [, setO] = createSignal(0); createEffect(() => c(), () => { st.write = T(() => { setO(1); return "ok"; }); }); createMemo(() => { st.flush = T(() => { flush(); return "ok"; }); return 0; }); }); st.after = T(() => { flush(); return "ok"; }); return st; });
P("X-1 no try/catch: flush inside the root body, effect writes", () => { const st: any = { ran: 0 }; createRoot(() => { const [c] = createSignal(0); const [, setO] = createSignal(0); createEffect(() => c(), () => { st.ran++; setO(1); st.wrote = true; }); st.flush = T(() => { flush(); return "ok"; }); }); return st; });
P("T-01b read own write", () => { const st: any = {}; const h = createRoot(() => { const [c, setC] = createSignal(0, { ownedWrite: true }); const [e, setE] = createSignal(0); createMemo(() => { setC(5); st.memoUntracked = untrack(c); return 0; }); createMemo(() => { setC(6); st.memoTracked = c(); return 0; }); createEffect(() => 1, () => { setE(9); st.effectCallbackRead = untrack(e); }); return { c, setC, e }; }); const [p, setP] = createSignal(0); setP(3); st.eventRead = p(); flush(); st.afterFlush = { c: h.c(), e: h.e(), p: p() }; return st; });
