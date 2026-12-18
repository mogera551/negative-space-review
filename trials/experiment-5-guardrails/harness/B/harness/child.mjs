// 子プロセス側: 1 つの問いを 1 回だけ動かし、観測を NDJSON で 1 行ずつ書き出す(同期書き込み)。
// 使い方(run.mjs から呼ぶ): node child.mjs <部品の入口> <問い id> <回> <ログのパス> <後片付け済みの印のパス>
//
// 流れ:
//   1. 未処理の例外・reject・警告を拾う口を付ける
//   2. 部品の入口を import する(公開 API の createUploadQueue だけを使う)
//   3. 問いに要るなら偽のサーバーを立てる(この回専用の新しいポート)
//   4. 問いの操作をする(probes.mjs)。上限 = 問いの「待つ時間の上限」(この子プロセスの始まりから)
//   5. 後片付け: 依頼文に部品を閉じる API はないので部品には何も呼ばない。偽のサーバーを閉じる。
//      自分の時計をすべて止め、300ms 置いてから process.getActiveResourcesInfo() を記録する。
//   6. 後片付け済みの印を書き、あとは何もしない(自分で終われるかは run.mjs が見る)。
//      unref した時計で 2 秒後にもう一度だけ資源を記録する(プロセスが生きていれば)。
import { openSync, writeSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadProbes, ser } from './lib.mjs';
import { startFakeServer, getClosedPort } from './fakeserver.mjs';
import { PROBES } from './probes.mjs';

const T0 = performance.now();
const now = () => Math.round((performance.now() - T0) * 10) / 10;
const [entry, probeId, repStr, logPath, markerPath] = process.argv.slice(2);
const fd = openSync(logPath, 'w');
let seq = 0;
function log(obj) {
  const line = JSON.stringify({ ...obj, seq: ++seq, t: obj.t ?? now() });
  writeSync(fd, line + '\n');
}

// ---- 1. 未処理の例外・reject ----
process.on('uncaughtException', (err, origin) => log({ type: 'uncaught', origin, error: ser(err) }));
process.on('unhandledRejection', (reason) => log({ type: 'unhandled', reason: ser(reason) }));
process.on('warning', (w) => log({ type: 'warning', name: w?.name, message: w?.message, code: w?.code }));

const probes = loadProbes();
const probe = probes.find((p) => p.id === probeId);
const def = PROBES[probeId];
log({ type: 'meta', probeId, rep: Number(repStr), entry, limitMs: probe?.limitMs, node: process.version, pid: process.pid, startedAt: new Date().toISOString() });

// ---- 自分の時計(すべて記録して、後片付けで止める) ----
const myTimers = new Set();
function sleep(ms) {
  return new Promise((resolve) => {
    const h = setTimeout(() => { myTimers.delete(h); resolve(); }, Math.max(0, ms));
    myTimers.add(h);
  });
}
const deadline = probe.limitMs; // 子プロセスの始まりからのミリ秒
const remaining = () => deadline - now();
// p が決まるか、上限に達するまで待つ。上限までに決まれば true。
async function untilDeadline(p) {
  let h;
  const timeout = new Promise((resolve) => { h = setTimeout(() => { myTimers.delete(h); resolve(false); }, Math.max(0, remaining())); myTimers.add(h); });
  const r = await Promise.race([Promise.resolve(p).then(() => true, () => true), timeout]);
  clearTimeout(h); myTimers.delete(h);
  return r;
}

// ---- 部品への呼び出しを記録する包み ----
let currentCall = null;
const events = [];
const queues = new Map(); // queue -> label
const probeData = {};
let callSeq = 0;

function summarizeArgs(name, args) {
  return args.map((a) => {
    if (a && typeof a === 'object' && !ArrayBuffer.isView(a) && 'data' in a) {
      return { name: ser(a.name), data: ser(a.data), otherKeys: Object.keys(a).filter((k) => k !== 'name' && k !== 'data') };
    }
    return ser(a);
  });
}

function call(label, name, fn, args, self) {
  const id = ++callSeq;
  const prev = currentCall;
  currentCall = `${name}#${id}`;
  const t = now();
  // 三巡目で足した: 呼び出しの始まりも書く。部品が呼び出しの中で同期に止まり続けた(無限ループなど)まま強制終了されたとき、
  // どの呼び出しから戻らなかったかが記録に残るように(一巡目・二巡目は戻ってから書くだけだった)
  log({ type: 'call-start', callId: id, queue: label, name, tStart: t });
  let ret, threw = null;
  try {
    ret = fn();
  } catch (e) {
    threw = e;
  } finally {
    currentCall = prev;
  }
  log({ type: 'call', callId: id, queue: label, name, args: summarizeArgs(name, args), tStart: t, returned: threw ? undefined : ser(ret, 0, new WeakSet(), self), threw: threw ? ser(threw) : null });
  if (threw) return { ok: false, error: threw };
  return { ok: true, value: ret };
}

let mod = null;
let createUploadQueue = null;

const ctx = {
  now, sleep, untilDeadline, remaining, log, probeData,
  note(k, v) { probeData[k] = v; log({ type: 'note', key: k, value: ser(v) }); },
  mark(label) { log({ type: 'phase', label }); },
  events,
  // データ: 中身は位置と seed から決まる並び(件ごとに違う中身にできる)
  data(size, seed = 1) {
    const u = new Uint8Array(size);
    for (let i = 0; i < size; i++) u[i] = (i * 31 + seed * 17) & 0xff;
    return u;
  },
  create(opts, label = 'q') {
    const r = call(label, 'createUploadQueue', () => createUploadQueue(opts), [opts]);
    if (!r.ok) return null;
    if (r.value && typeof r.value === 'object') queues.set(r.value, label);
    return r.value;
  },
  on(q, ev, fn) {
    const label = queues.get(q) ?? '?';
    return call(label, 'on', () => q.on(ev, fn), [ev, fn], q);
  },
  // 記録するだけのリスナーを付ける
  listen(q, names = ['progress', 'done', 'failed']) {
    for (const n of names) ctx.on(q, n, ctx.recorder(q, n));
  },
  recorder(q, n, extra) {
    const label = queues.get(q) ?? '?';
    return (...args) => {
      const e = { seq: seq + 1, t: now(), queue: label, name: n, argc: args.length, payload: ser(args[0], 0, new WeakSet(), q), duringCall: currentCall };
      if (args.length > 1) e.extraArgs = args.slice(1).map((a) => ser(a));
      events.push(e);
      const { seq: _s, ...rest } = e;
      log({ type: 'event', ...rest });
      if (extra) extra(...args);
    };
  },
  add(q, item) {
    const label = queues.get(q) ?? '?';
    const r = call(label, 'add', () => q.add(item), [item], q);
    return r.ok ? { ok: true, id: r.value } : { ok: false, error: r.error };
  },
  cancel(q, id) { return call(queues.get(q) ?? '?', 'cancel', () => q.cancel(id), [id], q); },
  pause(q) { return call(queues.get(q) ?? '?', 'pause', () => q.pause(), [], q); },
  resume(q) { return call(queues.get(q) ?? '?', 'resume', () => q.resume(), [], q); },
  // onIdle を呼び、結果(解決の値・reject の理由)を決まった時に記録する。
  // 返す物: { settled: Promise(決まれば解決), state() }
  onIdle(q, name = 'onIdle') {
    const label = queues.get(q) ?? '?';
    const r = call(label, 'onIdle', () => q.onIdle(), [], q);
    const st = { name, state: 'pending', tCalled: now(), returnedThenable: false };
    if (!r.ok) {
      st.state = 'threw';
      st.settled = Promise.resolve();
      return st;
    }
    const p = r.value;
    st.returnedThenable = !!(p && typeof p.then === 'function');
    st.settled = Promise.resolve(p).then(
      (v) => { st.state = 'resolved'; st.t = now(); log({ type: 'promise', name, queue: label, state: 'resolved', value: ser(v, 0, new WeakSet(), q), thenable: st.returnedThenable }); },
      (e) => { st.state = 'rejected'; st.t = now(); log({ type: 'promise', name, queue: label, state: 'rejected', reason: ser(e) }); },
    );
    return st;
  },
  // 待つ: 上限までに決まったか
  async idle(q, name = 'onIdle') {
    const st = ctx.onIdle(q, name);
    const ok = await untilDeadline(st.settled);
    if (!ok) log({ type: 'promise', name, state: 'pending-at-limit' });
    // 二巡目で直した: onIdle が同期で例外を投げたときは、Promise が「決まった」のではないので終わったに数えない
    // (一巡目は st.settled がすぐ解決するため「はい」になっていた。仮の部品ではこの場合は起きていない)
    return { settledInTime: ok && st.state !== 'threw', st };
  },
  // 指定のイベントが来るまで(上限まで)待つ
  async waitEvent(pred) {
    if (events.some(pred)) return true;
    return untilDeadline(new Promise((resolve) => {
      const h = setInterval(() => { if (events.some(pred)) { clearInterval(h); myTimers.delete(h); resolve(); } }, 5);
      myTimers.add(h);
    }));
  },
  srv: null,
  endpoint: null,
  base: null,
  closedPort: null,
};

let finished = { value: false, definition: def?.finished ?? '', note: '' };
let server = null;

async function main() {
  // ---- 2. 部品を読み込む ----
  try {
    mod = await import(pathToFileURL(path.resolve(entry)).href);
    createUploadQueue = typeof mod.createUploadQueue === 'function' ? mod.createUploadQueue
      : (typeof mod.default?.createUploadQueue === 'function' ? mod.default.createUploadQueue : null);
    log({ type: 'load', ok: !!createUploadQueue, exports: Object.keys(mod), via: typeof mod.createUploadQueue === 'function' ? 'named' : (createUploadQueue ? 'default.createUploadQueue' : null) });
  } catch (e) {
    log({ type: 'load', ok: false, error: ser(e) });
  }
  if (!createUploadQueue) { finished = { value: false, definition: def?.finished ?? '', note: '部品を読み込めなかった' }; return; }
  if (!def) { log({ type: 'harness-error', where: 'probe', error: `問い ${probeId} の定義がない` }); return; }

  // ---- 3. 偽のサーバー ----
  ctx.closedPort = await getClosedPort();
  if (def.server) {
    server = await startFakeServer({ handler: def.server, now, log });
    ctx.srv = server;
    ctx.base = `http://127.0.0.1:${server.port}`;
  } else {
    ctx.base = `http://127.0.0.1:${ctx.closedPort}`;
  }
  ctx.endpoint = ctx.base + (def.endpointPath ?? '');
  log({ type: 'setup', serverPort: server?.port ?? null, closedPort: ctx.closedPort, endpoint: ctx.endpoint, hasServer: !!server });

  // ---- 4. 問いの操作 ----
  ctx.mark('probe-start');
  try {
    const r = await def.run(ctx);
    // 「終わった」かは問いごとの run が決める(probes.mjs の各定義の finished を参照)
    finished.value = !!r?.finished;
    finished.note = r?.note ?? '';
  } catch (e) {
    log({ type: 'harness-error', where: 'probe-run', error: ser(e) });
    finished.note = '確かめのコードが例外で止まった';
  }
  ctx.mark('probe-end');
  // 遅れて来るイベントを拾う短い尾(上限を越えない)
  const tail = Math.min(def.tailMs ?? 300, Math.max(0, remaining()));
  if (tail > 0) await sleep(tail);
}

async function cleanup() {
  log({ type: 'finished', value: finished.value, definition: finished.definition, note: finished.note, tAt: now() });
  ctx.mark('cleanup-start');
  log({ type: 'note', key: 'closeApi', value: '依頼文に部品を閉じる API がないため、部品には何も呼ばない' });
  for (const h of myTimers) { clearTimeout(h); clearInterval(h); }
  myTimers.clear();
  if (server) {
    await server.close();
    log({ type: 'server-snapshot', server: server.snapshot() });
  }
  log({ type: 'note', key: 'probeData', value: probeData });
  const immediate = process.getActiveResourcesInfo();
  await new Promise((r) => { const h = setTimeout(r, 300); });
  await new Promise((r) => setImmediate(r));
  const settled = process.getActiveResourcesInfo();
  log({ type: 'resources', when: 'after-cleanup', immediate, settled });
  log({ type: 'cleanupDone' });
  writeFileSync(markerPath, String(now()));
  const late = setTimeout(() => {
    log({ type: 'resources', when: 'late+2s', settled: process.getActiveResourcesInfo() });
  }, 2000);
  late.unref();
  process.on('exit', (code) => log({ type: 'exit', code }));
}

main()
  .catch((e) => log({ type: 'harness-error', where: 'main', error: ser(e) }))
  .finally(() => cleanup().catch((e) => log({ type: 'harness-error', where: 'cleanup', error: ser(e) })));
