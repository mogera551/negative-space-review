// @vitest-environment node
// 入力の構造の表(S 行)と、残りの自由の行を実装に当てる一時的な確認。起きたことを記録するだけ。
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import {
  createRemoteCoreProxy,
  RemoteShellProxy,
} from "../packages/remote/src/index.js";
import type { ClientMessage, ServerMessage, ClientTransport, ServerTransport } from "../packages/remote/src/types.js";
import { buildDeclarationFingerprint } from "../packages/remote/src/declarationFingerprint.js";

const out: Record<string, unknown> = {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const describeErr = (e: any) => ({ name: e?.name, code: e?.code, message: String(e?.message).slice(0, 140) });
const mkLog = () => { const lines: string[] = []; return { lines, logger: { warn: (...a: any[]) => lines.push("warn: " + String(a[0]).slice(0, 110)), error: (...a: any[]) => lines.push("error: " + String(a[0]).slice(0, 110)), info: () => {}, debug: () => {} } as any }; };

const DECL = {
  protocol: "wc-bindable", version: 1,
  properties: [{ name: "value", event: "value-changed" }, { name: "other", event: "other-changed" }],
  inputs: [{ name: "inp" }],
  commands: [{ name: "run" }, { name: "boom" }],
} as const;

class Core extends EventTarget {
  static wcBindable = DECL;
  value: unknown = "v0"; other: unknown = 1; inpWrites: unknown[] = [];
  set inp(v: unknown) { this.inpWrites.push(v); }
  run(...args: unknown[]) { return { n: args.length, args }; }
  boom() { const e: any = new Error("boom"); Object.defineProperty(e, "name", { get() { throw new Error("name getter"); } }); throw e; }
}

function shellHarness(options: any = {}) {
  const sent: any[] = []; let handler: any; const log = mkLog();
  const core = new Core();
  const shell = new RemoteShellProxy(core, { send: (m) => { sent.push(JSON.parse(JSON.stringify(m))); }, onMessage: (h) => { handler = h; } } as ServerTransport, { logger: log.logger, ...options });
  return { core, shell, sent, deliver: (m: any) => handler(m), log: log.lines };
}
function proxyHarness(options: any = {}) {
  let handler: any; let closeH: any; const sent: ClientMessage[] = []; const log = mkLog();
  const client: ClientTransport = { send: (m) => { sent.push(m); }, onMessage: (h) => { handler = h; }, onClose: (h) => { closeH = h; } };
  const proxy: any = createRemoteCoreProxy(DECL as any, client, { logger: log.logger, ...options });
  return { proxy, sent, deliver: (m: any) => handler(m), log: log.lines };
}
const sync = (over: Record<string, unknown> = {}) => ({
  type: "sync", values: { value: "v0", other: 1 },
  capabilities: { setAck: true, undefinedProperties: true, getterFailures: true },
  declarationFingerprint: buildDeclarationFingerprint(DECL as any), ...over,
});
const summarize = (m: any) => m && ({ type: m.type, id: m.id, code: m.error?.code, name: m.error?.name, value: m.value });

test("S-01..S-04 ids, S-06..S-08 names, S-13 S-17 args", async () => {
  const r: any = {};
  for (const [label, id] of [["S-01 empty", ""], ["S-02 256 units", "x".repeat(256)], ["S-02 257 units", "x".repeat(257)], ["S-03 lone surrogate", "a\ud800"], ["S-04 number", 7], ["S-04 null", null]] as const) {
    const h = shellHarness();
    h.deliver({ type: "set", id, name: "inp", value: 1 });
    r[label] = { replies: h.sent.map(summarize), coreWrites: h.core.inpWrites.length, log: h.log.length };
  }
  const h = shellHarness();
  h.deliver({ type: "cmd", id: "n1", name: "toString", args: [] });
  h.deliver({ type: "cmd", id: "n2", name: "__proto__", args: [] });
  h.deliver({ type: "cmd", id: "n3", name: "RUN", args: [] });
  h.deliver({ type: "cmd", id: "n4", name: "@WC-Bindable/x", args: [] });
  h.deliver({ type: "cmd", id: "n5", name: "run", args: "notarray" });
  h.deliver({ type: "cmd", id: "n6", name: "run" });
  h.deliver({ type: "cmd", id: "n7", name: "run", args: [1, 2, 3, 4, 5] });
  h.deliver({ type: "cmd", id: "n8", name: "boom", args: [] });
  await sleep(5);
  r["names and args"] = h.sent.map(summarize);
  out["ids names args"] = r;
});

test("S-14 S-15 S-22 S-26 S-27 S-28 S-29 values at the call site", async () => {
  const h = proxyHarness();
  h.deliver(sync());
  const r: any = {};
  const tryset = (label: string, v: unknown) => {
    const before = h.sent.length;
    try { h.proxy.set("inp", v); r[label] = "sent " + JSON.stringify(h.sent[h.sent.length - 1]).slice(0, 90); } catch (e) { r[label] = describeErr(e); }
    if (h.sent.length === before && typeof r[label] === "string") r[label] += " (nothing sent)";
  };
  const sparse = [1, , 3]; tryset("S-14 sparse", sparse);
  const extra: any = [1, 2]; extra.foo = "bar"; tryset("S-15 extra own prop", extra);
  tryset("S-22 __proto__ key", JSON.parse('{"__proto__":{"polluted":true},"a":1}'));
  const shared = { k: 1 }; tryset("S-26 shared (not a cycle)", { a: shared, b: shared });
  const deep = (n: number) => { let v: any = 1; for (let i = 0; i < n; i++) v = [v]; return v; };
  tryset("S-27 depth 256", deep(256)); r["S-27 depth 256"] = String(r["S-27 depth 256"]).slice(0, 40);
  tryset("S-27 depth 257", deep(257));
  tryset("S-28 -0", -0); tryset("S-28 1e400", 1e400); tryset("S-28 2^53+1", 2 ** 53 + 1);
  tryset("S-29 lone surrogate value", "a\ud800"); tryset("S-29 lone surrogate key", { ["k\ud800"]: 1 });
  out["call-site values"] = r;
  h.proxy.dispose();
});

test("S-18 S-19 S-20 S-21 S-33 S-35 sync shapes; F-44", async () => {
  const r: any = {};
  const trySync = async (label: string, over: Record<string, unknown>) => {
    const h = proxyHarness();
    const p = h.proxy.invoke("run", 1).then(() => "resolved", (e: any) => describeErr(e).code);
    h.deliver(sync(over));
    const state = await Promise.race([p, sleep(20).then(() => "accepted (call sent)")]);
    r[label] = { state, sentCmd: h.sent.some((m) => m.type === "cmd"), log: h.log.slice(0, 2) };
    h.proxy.dispose(); await p;
  };
  await trySync("S-18 undefinedProperties duplicate", { undefinedProperties: ["other", "other"], values: { value: "v0" } });
  await trySync("S-18 name in values and undefinedProperties", { undefinedProperties: ["other"] });
  await trySync("S-20 getterFailures undeclared", { getterFailures: ["nope"] });
  await trySync("S-21 values has reserved key", { values: JSON.parse('{"value":"v0","other":1,"__proto__":1}') });
  const fp = buildDeclarationFingerprint(DECL as any);
  await trySync("S-19/F-44 fingerprint unsorted", { declarationFingerprint: { ...fp, properties: [...fp.properties].reverse() } });
  await trySync("S-19 fingerprint duplicate", { declarationFingerprint: { ...fp, commands: [...fp.commands, fp.commands[0]] } });
  await trySync("S-33 protocol case", { declarationFingerprint: { ...fp, protocol: "WC-Bindable" } });
  await trySync("S-33 version 1.5", { declarationFingerprint: { ...fp, version: 1.5 } });
  await trySync("S-35 undefinedProperties null", { undefinedProperties: null });
  await trySync("S-35 getterFailures null", { getterFailures: null });
  out["sync shapes"] = r;
});

test("S-35 S-34 F-11 throw shapes; S-05", async () => {
  const r: any = {};
  const tryThrow = async (label: string, error: any) => {
    const h = proxyHarness(); h.deliver(sync());
    const p = h.proxy.invoke("run", 1).then(() => "resolved", (e: any) => ({ ...describeErr(e), hasCause: "cause" in e, stack: typeof e.stack }));
    const id = (h.sent.find((m) => m.type === "cmd") as any).id;
    h.deliver({ type: "throw", id, error });
    r[label] = await p; h.proxy.dispose();
  };
  await tryThrow("S-35 code null", { name: "E", message: "m", code: null });
  await tryThrow("S-35 stack null", { name: "E", message: "m", stack: null });
  await tryThrow("S-34 cause not JsonValue (undefined inside)", { name: "E", message: "m", cause: { a: undefined, b: 1e400 } });
  await tryThrow("F-11 code WC_BINDABLE_TIMEOUT from the producer", { name: "E", message: "m", code: "WC_BINDABLE_TIMEOUT" });
  await tryThrow("F-10-like code WC_BINDABLE_MADE_UP", { name: "E", message: "m", code: "WC_BINDABLE_MADE_UP" });
  out["throw shapes"] = r;
});

test("F-61 F-74 S-10 declarations and depth", async () => {
  const r: any = {};
  class Dup extends EventTarget { static wcBindable = { protocol: "wc-bindable", version: 1, properties: [], inputs: [{ name: "x" }], commands: [{ name: "x" }] }; x() { return 1; } }
  try { new RemoteShellProxy(new Dup(), { send() {}, onMessage() {} } as any, { logger: mkLog().logger }); r["F-61 same name in inputs and commands (shell)"] = "accepted"; } catch (e) { r["F-61 same name in inputs and commands (shell)"] = describeErr(e); }
  const dupDecl = { protocol: "wc-bindable", version: 1, properties: [{ name: "p", event: "e1" }, { name: "p", event: "e2" }] };
  try { const p = createRemoteCoreProxy(dupDecl as any, { send() {}, onMessage() {} } as any, { logger: mkLog().logger }); r["S-10 duplicate property names (proxy)"] = "accepted"; p.dispose(); } catch (e) { r["S-10 duplicate property names (proxy)"] = describeErr(e); }
  for (const maxDepth of [63, 32, 1]) {
    try {
      const h = proxyHarness({ maxDepth }); h.deliver(sync());
      const deep = (n: number) => { let v: any = 1; for (let i = 0; i < n; i++) v = [v]; return v; };
      h.deliver({ type: "update", name: "value", value: deep(40) });
      r[`F-74 maxDepth=${maxDepth}`] = { construction: "accepted", depth40UpdateApplied: Array.isArray(h.proxy.value), log: h.log.slice(-1) };
      h.proxy.dispose();
    } catch (e) { r[`F-74 maxDepth=${maxDepth}`] = describeErr(e); }
  }
  out["declarations and depth"] = r;
});

test("write", () => { writeFileSync(new URL("./probe2-result.json", import.meta.url), JSON.stringify(out, null, 1)); });
