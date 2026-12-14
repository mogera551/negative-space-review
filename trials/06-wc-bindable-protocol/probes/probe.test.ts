// @vitest-environment node
// 台帳の行を実装に当てる一時的な確認。期待は書かず、起きたことを記録する。
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import vm from "node:vm";
import { WebSocketServer } from "ws";
import { bind } from "@wc-bindable/core";
import {
  createRemoteCoreProxy,
  RemoteShellProxy,
  WebSocketClientTransport,
  WebSocketServerTransport,
  toJsonValue,
} from "../packages/remote/src/index.js";
import type { ClientMessage, ServerMessage, ClientTransport, ServerTransport } from "../packages/remote/src/types.js";
import { buildDeclarationFingerprint } from "../packages/remote/src/declarationFingerprint.js";

const out: Record<string, unknown> = {};
const quiet = { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} } as any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const describeErr = (e: any) => ({ name: e?.name, code: e?.code, message: String(e?.message).slice(0, 160) });

const DECL = {
  protocol: "wc-bindable",
  version: 1,
  properties: [{ name: "value", event: "value-changed" }],
  inputs: [{ name: "inp" }],
  commands: [{ name: "run" }, { name: "slow" }, { name: "weird" }],
} as const;

class Core extends EventTarget {
  static wcBindable = DECL;
  _value: unknown = "v0";
  _inp: unknown = null;
  asyncEvent = false;
  get value() { return this._value; }
  setValue(v: unknown) { this._value = v; this.dispatchEvent(new CustomEvent("value-changed", { detail: v })); }
  set inp(v: unknown) {
    this._inp = v;
    if (this.asyncEvent) queueMicrotask(() => this.setValue(`from-inp:${JSON.stringify(v)}`));
    else this.setValue(`from-inp:${JSON.stringify(v)}`);
  }
  get inp() { return this._inp; }
  run(x: unknown) { return x; }
  slow() { return new Promise(() => {}); }
  weird() { return { get then() { throw new Error("then getter threw"); } }; }
}

function manual() {
  let handler: ((m: ServerMessage) => void) | null = null;
  let closeHandler: (() => void) | null = null;
  const sent: ClientMessage[] = [];
  let disposed = 0;
  const client: ClientTransport = {
    send: (m) => { sent.push(m); },
    onMessage: (h) => { handler = h; },
    onClose: (h) => { closeHandler = h; },
    dispose: () => { disposed++; },
  };
  return { client, sent, deliver: (m: any) => handler!(m), close: () => closeHandler!(), disposed: () => disposed };
}
const syncMsg = (values: Record<string, unknown> = { value: "v0" }) => ({
  type: "sync",
  values,
  capabilities: { setAck: true, undefinedProperties: true, getterFailures: true },
  declarationFingerprint: buildDeclarationFingerprint(DECL as any),
});

function syncPair() {
  let ch: any = null, sh: any = null;
  const log: string[] = [];
  const client: ClientTransport = { send: (m) => { log.push("c>s " + m.type); sh?.(m); }, onMessage: (h) => { ch = h; } };
  const server: ServerTransport = { send: (m) => { log.push("s>c " + m.type + ("id" in m ? "" : "")); ch?.(m); }, onMessage: (h) => { sh = h; } };
  return { client, server, log };
}

test("F-13 huge timeoutMs", async () => {
  const t = manual();
  const proxy = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  t.deliver(syncMsg());
  const results: unknown[] = [];
  for (const timeoutMs of [2_147_483_647, 2_147_483_648, 3_000_000_000, 1e12]) {
    const started = Date.now();
    const r = await Promise.race([
      proxy.invokeWithOptions("run", [1], { timeoutMs }).then(() => "resolved", (e: any) => ({ rejectedAfterMs: Date.now() - started, ...describeErr(e) })),
      sleep(300).then(() => "still pending after 300ms"),
    ]);
    results.push({ timeoutMs, r });
  }
  out["F-13"] = results;
  proxy.dispose();
});

test("F-14 huge syncTimeoutMs", async () => {
  const t = manual();
  const proxy = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet, syncTimeoutMs: 1e12 });
  const p = proxy.invoke("run", 1).then(() => "resolved", (e: any) => describeErr(e));
  const r = await Promise.race([p, sleep(300).then(() => "still pending after 300ms")]);
  out["F-14"] = r;
  proxy.dispose();
  await p;
});

test("F-15 F-16 options shapes", async () => {
  const t = manual();
  const proxy = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  t.deliver(syncMsg());
  const tryCall = async (label: string, options: any) => {
    let r: unknown;
    try {
      const p = proxy.invokeWithOptions("run", [1], options);
      r = await Promise.race([p.then(() => "resolved", (e: any) => ({ rejected: describeErr(e) })), sleep(50).then(() => "pending (accepted)")]);
    } catch (e) { r = { threwSync: describeErr(e) }; }
    return [label, r];
  };
  out["F-15"] = [
    await tryCall("options=null", null),
    await tryCall("options='x'", "x"),
    await tryCall("options=42", 42),
  ];
  out["F-16"] = [
    await tryCall("signal={aborted:false}", { signal: { aborted: false } }),
    await tryCall("signal={aborted:true}", { signal: { aborted: true } }),
    await tryCall("signal='x'", { signal: "x" }),
  ];
  out["F-16 pendingAfter"] = t.sent.filter((m) => m.type === "cmd").length;
  proxy.dispose();
});

test("F-58 F-59 proxy read and assign", async () => {
  const t = manual();
  const proxy: any = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  const r: any = {};
  r.readBeforeSync = proxy.value;
  r.inBeforeSync = "value" in proxy;
  try { proxy.inp = 5; r.assignInputBeforeSync = "no throw; sent=" + JSON.stringify(t.sent.map((m) => m.type)); } catch (e) { r.assignInputBeforeSync = describeErr(e); }
  t.deliver(syncMsg());
  r.sentAfterSync = t.sent.map((m) => JSON.stringify(m));
  try { proxy.value = 1; r.assignProperty = "no throw"; } catch (e) { r.assignProperty = describeErr(e); }
  try { proxy.unknownName = 1; r.assignUnknown = "no throw"; } catch (e) { r.assignUnknown = describeErr(e); }
  try { proxy.inp = undefined; r.assignInputUndefined = "no throw"; } catch (e) { r.assignInputUndefined = describeErr(e); }
  out["F-58 F-59"] = r;
  proxy.dispose();
});

test("F-62 queued value mutated", async () => {
  const t = manual();
  const proxy = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  const payload: any = { a: 1 };
  const p = proxy.setWithAck("inp", payload).catch(() => {});
  payload.a = 2; payload.evil = () => {};
  t.deliver(syncMsg());
  out["F-62"] = t.sent.filter((m) => m.type === "set").map((m) => JSON.stringify(m));
  proxy.dispose();
  await p;
});

test("V-07 cache object shared with bind callback", async () => {
  const t = manual();
  const proxy: any = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  const seen: any[] = [];
  bind(proxy, (name: string, value: any) => { seen.push(value); if (value && typeof value === "object") value.mutatedByListener = true; });
  const wire = { nested: { n: 1 } };
  t.deliver(syncMsg({ value: wire }));
  out["V-07"] = {
    cacheIsSameObjectAsDelivered: proxy.value === seen[seen.length - 1],
    cacheIsSameObjectAsTransportGave: proxy.value === wire,
    cacheAfterListenerMutation: JSON.stringify(proxy.value),
  };
  proxy.dispose();
});

test("W-12 order of update and ack", async () => {
  const r: any = {};
  for (const mode of ["sync-event", "async-event"]) {
    const { client, server, log } = syncPair();
    const core = new Core(); core.asyncEvent = mode === "async-event";
    const shell = new RemoteShellProxy(core, server, { logger: quiet });
    const proxy: any = createRemoteCoreProxy(DECL as any, client, { logger: quiet });
    log.length = 0;
    let valueAtAck: unknown;
    await proxy.setWithAck("inp", 1).then(() => { valueAtAck = proxy.value; });
    await sleep(5);
    r[mode] = { wire: [...log], proxyValueWhenAckResolved: valueAtAck, proxyValueLater: proxy.value };
    proxy.dispose(); shell.dispose();
  }
  out["W-12"] = r;
});

test("V-16 F-50 stale close and reconnect with the old transport", async () => {
  const a = manual();
  const proxy: any = createRemoteCoreProxy(DECL as any, a.client, { logger: quiet });
  a.deliver(syncMsg());
  // A は send の失敗で終わる
  (a.client as any).send = () => { throw new Error("socket gone"); };
  let threw: unknown;
  try { proxy.set("inp", 1); } catch (e) { threw = describeErr(e); }
  const b = manual();
  proxy.reconnect(b.client);
  b.deliver(syncMsg({ value: "v1" }));
  const pending = proxy.invoke("run", 1).then(() => "resolved", (e: any) => describeErr(e));
  a.close(); // 古い transport が後から close を報告する
  const r = await Promise.race([pending, sleep(50).then(() => "still pending (stale close ignored)")]);
  out["V-16"] = { setThrew: threw, afterStaleClose: r, valueAfter: proxy.value };
  // F-50: 終わった transport をもう一度渡す
  b.close();
  await pending;
  const r50: any = {};
  try { proxy.reconnect(b.client); r50.reconnectWithClosedTransport = "accepted"; r50.sentOnOld = b.sent.map((m) => m.type); } catch (e) { r50.reconnectWithClosedTransport = describeErr(e); }
  const q = proxy.invoke("run", 2).then(() => "resolved", (e: any) => describeErr(e));
  r50.callAfter = await Promise.race([q, sleep(50).then(() => "pending (queued behind a sync that the dead transport will never answer; ends by syncTimeoutMs)")]);
  out["F-50"] = r50;
  proxy.dispose();
  await q;
});

test("F-73 option ranges", async () => {
  const r: any = {};
  for (const [k, v] of [["maxPreSyncQueue", 0], ["maxPreSyncQueue", -1], ["maxPreSyncQueue", 1.5], ["maxPreSyncQueue", Infinity], ["maxPendingInvocations", Infinity], ["syncTimeoutMs", 0], ["syncTimeoutMs", Infinity]] as const) {
    const t = manual();
    try { const p = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet, [k]: v } as any); r[`${k}=${v}`] = "accepted"; p.dispose(); } catch (e) { r[`${k}=${v}`] = describeErr(e); }
  }
  out["F-73 F-72"] = r;
});

test("S-16 cross-realm values", async () => {
  const arr = vm.runInNewContext("[1,2,3]");
  const obj = vm.runInNewContext("({a:1})");
  const r: any = { toJsonValueArray: toJsonValue(arr, "value", 256), toJsonValueObject: toJsonValue(obj, "value", 256) };
  const t = manual();
  const proxy: any = createRemoteCoreProxy(DECL as any, t.client, { logger: quiet });
  t.deliver(syncMsg());
  try { proxy.set("inp", arr); r.setCrossRealmArray = "sent " + JSON.stringify(t.sent[t.sent.length - 1]); } catch (e) { r.setCrossRealmArray = describeErr(e); }
  out["S-16"] = r;
  proxy.dispose();
});

test("S-09 F-06 V-22 producer replies", async () => {
  const sent: any[] = []; let handler: any;
  const server: ServerTransport = { send: (m) => { sent.push(m); }, onMessage: (h) => { handler = h; } };
  const core = new Core();
  const shell = new RemoteShellProxy(core, server, { logger: quiet });
  const r: any = {};
  handler({ type: "set", id: "a1", name: "x".repeat(300_000), value: 1 });
  r["S-09 throw message length for a 300,000-char name"] = sent[sent.length - 1]?.error?.message?.length;
  r["S-09 frame bytes"] = JSON.stringify(sent[sent.length - 1]).length;
  handler({ type: "cmd", id: "a2", name: "weird", args: [] });
  await sleep(5);
  r["F-06 thenable whose then getter throws"] = sent.filter((m) => m.id === "a2").map((m) => ({ type: m.type, error: m.error && { name: m.error.name, code: m.error.code, message: m.error.message } }));
  // W-17/W-18: 決着しないコマンドで保留を埋める
  const shell2sent: any[] = []; let h2: any;
  const core2 = new Core();
  const shell2 = new RemoteShellProxy(core2, { send: (m) => { shell2sent.push(m); }, onMessage: (h) => { h2 = h; } }, { logger: quiet, maxPendingCalls: 3 });
  for (let i = 0; i < 4; i++) h2({ type: "cmd", id: "s" + i, name: "slow", args: [] });
  h2({ type: "cmd", id: "ok", name: "run", args: [7] });
  await sleep(5);
  r["W-18 after 3 never-settling commands (maxPendingCalls=3)"] = shell2sent.map((m) => ({ type: m.type, id: m.id, code: m.error?.code }));
  out["producer"] = r;
  shell.dispose(); shell2.dispose();
});

test("F-36 F-69 over real WebSocket", async () => {
  const wss = new WebSocketServer({ port: 0 });
  await new Promise<void>((r) => wss.on("listening", () => r()));
  const port = (wss.address() as any).port;
  const core = new Core();
  const serverLogs: string[] = []; const clientLogs: string[] = [];
  const mk = (sink: string[]) => ({ warn: (...a: any[]) => sink.push("warn: " + String(a[0]).slice(0, 150)), error: (...a: any[]) => sink.push("error: " + String(a[0]).slice(0, 150)), info: () => {}, debug: () => {} }) as any;
  let shell: RemoteShellProxy | null = null; let serverSocket: any = null; let serverSendCount = 0;
  wss.on("connection", (ws) => {
    if (shell !== null) { new RemoteShellProxy(core, new WebSocketServerTransport(ws as any, { logger: quiet }), { logger: quiet }); return; }
    serverSocket = ws;
    const origSend = ws.send.bind(ws);
    (ws as any).send = (d: any, ...rest: any[]) => { serverSendCount++; return origSend(d, ...rest); };
    shell = new RemoteShellProxy(core, new WebSocketServerTransport(ws as any, { logger: mk(serverLogs) }), { logger: mk(serverLogs) });
  });
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  let rawFramesAtClient = 0;
  ws.addEventListener("message", () => { rawFramesAtClient++; });
  const proxy: any = createRemoteCoreProxy(DECL as any, new WebSocketClientTransport(ws, { logger: mk(clientLogs) }), { logger: mk(clientLogs) });
  const seen: any[] = [];
  bind(proxy, (_n: string, v: any) => seen.push(typeof v === "string" ? v.slice(0, 12) + (v.length > 12 ? `…(${v.length})` : "") : v));
  await sleep(200);
  const r: any = { afterHandshake: { proxyValue: proxy.value, seen: [...seen] } };
  // F-36: 1 MiB を超える update
  core.setValue("B".repeat(1_200_000));
  await sleep(300);
  const active = await Promise.race([proxy.invoke("run", 1).then((v: any) => "invoke resolved (proxy is Active): " + v, (e: any) => JSON.stringify(describeErr(e))), sleep(500).then(() => "invoke pending")]);
  r["F-36"] = {
    coreValueLength: (core.value as string).length,
    proxyValueAfterOversizedUpdate: String(proxy.value).slice(0, 30),
    proxyEqualsCore: proxy.value === core.value,
    proxyState: active,
    clientLogs: [...clientLogs],
    serverLogs: [...serverLogs],
    seen: [...seen],
  };
  // F-35: この大きな値のまま、別の consumer が接続する
  {
    const logs2: string[] = [];
    const ws2 = new WebSocket(`ws://127.0.0.1:${port}`);
    const proxy2: any = createRemoteCoreProxy(DECL as any, new WebSocketClientTransport(ws2, { logger: mk(logs2) }), { logger: mk(logs2), syncTimeoutMs: 600 });
    const started = Date.now();
    const call = await proxy2.invoke("run", 1).then((v: any) => "resolved " + v, (e: any) => ({ afterMs: Date.now() - started, ...describeErr(e) }));
    r["F-35 second consumer while the value is 1.2 MB"] = { call, inProxy: "value" in proxy2, logs: logs2 };
    proxy2.dispose(); ws2.close();
    await sleep(100);
  }
  // 小さい値に戻すと届く
  core.setValue("small");
  await sleep(100);
  r["F-36 next small update"] = { proxyValue: proxy.value };
  // F-69: consumer の dispose は producer に伝わるか
  const framesBefore = rawFramesAtClient; const sendsBefore = serverSendCount;
  proxy.dispose();
  await sleep(150);
  core.setValue("after-dispose-1"); core.setValue("after-dispose-2");
  await sleep(150);
  r["F-69"] = {
    clientSocketReadyStateAfterDispose: ws.readyState,
    serverSocketReadyState: serverSocket.readyState,
    shellDisposed: (shell as any)._disposed,
    updatesSentByShellAfterConsumerDispose: serverSendCount - sendsBefore,
    framesArrivingAtClientSocketAfterDispose: rawFramesAtClient - framesBefore,
  };
  ws.close();
  await sleep(150);
  r["F-69 after the app closes the socket"] = { shellDisposed: (shell as any)._disposed };
  out["ws"] = r;
  await new Promise<void>((res) => wss.close(() => res()));
});

test("write", () => {
  writeFileSync(new URL("./probe-result.json", import.meta.url), JSON.stringify(out, null, 2));
});
