// 子プロセスの側。部品を読み込み、問い 1 つの操作を 1 回だけ行い、起きたことを JSONL に書く。
// 使い方(run.mjs から fork される): node child.mjs <部品の入口> <問い id> <url> <記録の JSONL>
//
// 記録は、メモリに持ちつつ非同期でファイルに書き、終わるときに <記録>.final へ全部を同期で書く(詳しくは log の注釈)。
// 子が落ちても(.final)、強制の打ち切りで止められても(非同期で書き終えた所まで)、記録が残る。
// 時刻はすべて t0(部品の関数を呼ぶ直前)からのミリ秒。親(偽サーバー)と合わせるため、t0 の絶対時刻も書く。

import { openSync, write as fsWrite, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { describe } from './lib/describe.mjs';
import { PROBES } from './probes.mjs';

const [, , entryArg, probeId, urlArg, rawFile] = process.argv;
const probe = PROBES[probeId];
const epoch = () => performance.timeOrigin + performance.now();

let t0Epoch = epoch();
let phase = 'load';
const now = () => Math.round((epoch() - t0Epoch) * 10) / 10;

// 二巡目で直した: はじめは appendFileSync で 1 行ごとにファイルを開き直していたが、D ドライブで 1 回最大約 9ms かかり
// (仮の部品の記録で行の間に約 14ms の空きが続いた)、同期の書き込みの間は部品も止まって時刻の観測を乱すので、
// ファイルを 1 度だけ開き、writeSync で書くようにした(1 回約 0.01ms)。writeSync は戻った時点で OS に渡っているので、
// 子が落ちても打ち切られても、そこまでの記録は残る。開いた fd は getActiveResourcesInfo には出ない(確かめた)。
//
// 二巡目でさらに直した: writeSync でも、180 回のうち 29 回で、書き込みが 1 回約 10ms 止まった(createEventStream と on の間で見つけた)。
// 同期の書き込みは部品の動きも止めるので、次のようにした。
//   - 行はすべてメモリ(allLines)に持ち、ファイルへは非同期の fs.write(スレッドプール)で順に書く。主のスレッドは止めない。
//   - プロセスが終わるとき('exit'。正常に終わったときも、未処理の例外で落ちたときも出る)に、全部の行を <記録>.final に同期で書く。
//     親は .final があればそれを、なければ(強制の打ち切りで止めたとき)ストリームのファイルを読む。
//   - 書き込みの途中は FSReqCallback が getActiveResourcesInfo に出うるが、残った物を測る時点では、前の書き込みは 100ms 以上前に終わっている。
let rawFd = null;
try {
  rawFd = openSync(rawFile, 'a');
} catch {
  rawFd = null;
}
const allLines = [];
let queue = [];
let writing = false;
function pump() {
  if (writing || queue.length === 0 || rawFd === null) return;
  const chunk = queue.join('');
  queue = [];
  writing = true;
  fsWrite(rawFd, chunk, () => {
    writing = false;
    pump();
  });
}
function log(entry) {
  try {
    const line = JSON.stringify({ t: now(), phase, ...entry }) + '\n';
    allLines.push(line);
    queue.push(line);
    pump();
  } catch {
    /* 書けないときは何もしない */
  }
}
process.on('exit', () => {
  try {
    writeFileSync(rawFile + '.final', allLines.join(''));
  } catch {
    /* 書けないときは何もしない */
  }
});

// ---- 未処理の例外と reject を拾う ----
// 既定: uncaughtException と unhandledRejection に聞き手を置き、記録してプロセスは続ける。
// probe.processMode === 'monitor'(P60): 落ちるかどうかを見る問いなので、既定の動き(落ちる)を変えないよう、
//   uncaughtExceptionMonitor だけを置く(unhandledRejection は Node 22 の既定で uncaught に変わり、monitor に届く)。
if (probe && probe.processMode === 'monitor') {
  process.on('uncaughtExceptionMonitor', (err, origin) => log({ kind: 'uncaught', origin, error: describe(err), monitorOnly: true }));
} else {
  process.on('uncaughtException', (err, origin) => log({ kind: 'uncaught', origin, error: describe(err) }));
  process.on('unhandledRejection', (reason) => log({ kind: 'unhandledRejection', reason: describe(reason) }));
}
process.on('warning', (w) => log({ kind: 'warning', warning: describe(w) }));

// ---- 親との連絡(IPC) ----
const serverEvents = [];
const serverWaiters = [];
let onServerClosed = null;
// 親の時計 - 子の時計(ミリ秒)。t0 の前に IPC の往復で測る(syncClock)。
let clockOffset = 0;
let pongWaiter = null;
process.on('message', (m) => {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'pong') {
    if (pongWaiter) pongWaiter(m);
  } else if (m.type === 'srv') {
    const e = { ...m, t: Math.round((m.epoch - clockOffset - t0Epoch) * 10) / 10 };
    serverEvents.push(e);
    for (const w of [...serverWaiters]) {
      if (w.pred(e)) {
        serverWaiters.splice(serverWaiters.indexOf(w), 1);
        w.resolve(e);
      }
    }
  } else if (m.type === 'server-closed') {
    if (onServerClosed) onServerClosed(m);
  }
});

// ---- 子の側のタイマー(窓が閉じたらすべて消す) ----
const timers = new Set();
function hsleep(ms) {
  return new Promise((res) => {
    const tm = setTimeout(() => {
      timers.delete(tm);
      res();
    }, Math.max(0, ms));
    timers.add(tm);
  });
}
function clearAllTimers() {
  for (const tm of timers) clearTimeout(tm);
  timers.clear();
}

// ---- 問いの操作が使う道具(h) ----
let stream;
let poller = null;
let lastReady;
const h = {
  url: urlArg,
  limitMs: probe ? probe.limitMs : 0,
  opClosed: false,
  now,
  log,
  sleep: hsleep,
  mark(note, extra) {
    log({ kind: 'mark', note, ...extra });
  },
  readReady(s = stream) {
    if (!s || (typeof s !== 'object' && typeof s !== 'function')) return { t: 'no-stream' };
    try {
      return describe(s.readyState);
    } catch (e) {
      return { t: 'getter-threw', err: describe(e) };
    }
  },
  sampleReady(reason) {
    if (!stream) return;
    const v = h.readReady();
    const key = JSON.stringify(v);
    if (key !== lastReady) {
      lastReady = key;
      log({ kind: 'state', name: 'readyState', value: v, reason });
    }
  },
  startPoll(ms) {
    h.stopPoll();
    poller = setInterval(() => h.sampleReady('poll'), ms);
  },
  stopPoll() {
    if (poller) clearInterval(poller);
    poller = null;
  },
  // 依頼文の createEventStream(url, opts) を呼ぶ。opts を省くときは引数 1 つで呼ぶ。
  create(url, opts) {
    const args = opts === undefined ? [url] : [url, opts];
    const label = opts === undefined ? 'createEventStream(url)' : 'createEventStream(url, opts)';
    // 呼び出しの記録の t は呼ぶ直前の時刻、returnedAt は戻った時刻(呼び出しの中で同期に起きたことの順がわかるように)
    let ret;
    const t = now();
    try {
      ret = createEventStream(...args);
    } catch (e) {
      log({ kind: 'call', what: label, t, returnedAt: now(), threw: describe(e) });
      return undefined;
    }
    log({ kind: 'call', what: label, t, returnedAt: now(), returned: describe(ret) });
    trackThenable(label, ret);
    stream = ret;
    h.sampleReady('after-create');
    if (probe.pollMs !== 0) h.startPoll(probe.pollMs || 10);
    return ret;
  },
  // on(name, listener) を登録する。呼ばれたら引数と readyState を記録する。
  on(s, name, { label, onCall } = {}) {
    if (!s || typeof s.on !== 'function') {
      log({ kind: 'call', what: `on('${name}')`, threw: { t: 'harness', message: 'stream.on が関数でない' } });
      return;
    }
    let count = 0;
    const listener = function (...args) {
      count += 1;
      log({ kind: 'event', name, label: label || name, count, args: args.map((a) => describe(a)), readyState: h.readReady() });
      if (onCall) return onCall(args, count);
      return undefined;
    };
    try {
      const r = s.on(name, listener);
      log({ kind: 'call', what: `on('${name}')${label ? ' [' + label + ']' : ''}`, returnedSelf: r === s });
    } catch (e) {
      log({ kind: 'call', what: `on('${name}')`, threw: describe(e) });
    }
  },
  close(s = stream, why = 'op') {
    if (why === 'op') h.opClosed = true;
    if (!s || typeof s.close !== 'function') {
      log({ kind: 'call', what: 'close()', why, threw: { t: 'harness', message: 'stream.close が関数でない' } });
      return;
    }
    let r;
    const t = now();
    try {
      r = s.close();
    } catch (e) {
      log({ kind: 'call', what: 'close()', why, t, returnedAt: now(), threw: describe(e), readyState: h.readReady() });
      return;
    }
    log({ kind: 'call', what: 'close()', why, t, returnedAt: now(), returned: describe(r), readyState: h.readReady() });
    trackThenable('close()', r);
  },
  abort(controller) {
    const t = now();
    controller.abort();
    log({ kind: 'call', what: 'controller.abort()', t, returnedAt: now(), readyState: h.readReady() });
  },
  // 偽サーバーで起きたこと(親から IPC で届く)を待つ
  waitServer(ev, pred = () => true) {
    const hit = serverEvents.find((e) => e.ev === ev && pred(e));
    if (hit) return Promise.resolve(hit);
    return new Promise((resolve) => serverWaiters.push({ pred: (e) => e.ev === ev && pred(e), resolve }));
  },
  // 「open のあとで」: open のリスナーを足さずに確かめるため、readyState が 'open' になるのを 5ms ごとに見る。
  // 応答ヘッダーを送ってから 500ms たっても 'open' にならなければ、そこで先へ進み、その旨を記録する。
  async waitOpen() {
    let done = false;
    const byState = (async () => {
      while (!done) {
        const v = h.readReady();
        if (v && v.t === 'string' && v.v === 'open') return 'readyState';
        await hsleep(5);
      }
      return null;
    })();
    const byServer = h.waitServer('head').then(() => hsleep(500)).then(() => 'fallback');
    const how = await Promise.race([byState, byServer]);
    done = true;
    log({ kind: 'mark', note: how === 'readyState' ? 'readyState が open になった' : 'readyState が open にならず、応答ヘッダーの 500ms 後に進めた' });
    return how;
  },
};

// 親と子の時計のずれを測る。8 回往復し、往復の時間がいちばん短い回の値を使う。
// offset = 親の時刻 - (送った時刻 + 受けた時刻) / 2。誤差は往復の時間の半分以内。
async function syncClock() {
  let best = { offset: 0, rtt: Infinity };
  for (let i = 0; i < 8; i++) {
    const c1 = epoch();
    const pong = await new Promise((r) => {
      pongWaiter = r;
      process.send({ type: 'ping', i });
    });
    const c2 = epoch();
    pongWaiter = null;
    const rtt = c2 - c1;
    if (rtt < best.rtt) best = { offset: pong.parentEpoch - (c1 + c2) / 2, rtt };
  }
  return { offset: Math.round(best.offset * 100) / 100, rtt: Math.round(best.rtt * 100) / 100 };
}

function trackThenable(what, v) {
  if (!v || (typeof v !== 'object' && typeof v !== 'function') || typeof v.then !== 'function') return;
  log({ kind: 'promise', what, state: 'created' });
  try {
    v.then(
      (val) => log({ kind: 'promise', what, state: 'resolved', value: describe(val) }),
      (err) => log({ kind: 'promise', what, state: 'rejected', reason: describe(err) }),
    );
  } catch (e) {
    log({ kind: 'promise', what, state: 'then-threw', reason: describe(e) });
  }
}

// ---- 本体 ----
let createEventStream;
async function main() {
  if (!probe) {
    log({ kind: 'harness-error', message: `問い ${probeId} が probes.mjs にない` });
    return;
  }
  const loadStart = epoch();
  let mod;
  try {
    mod = await import(pathToFileURL(resolve(entryArg)).href);
  } catch (e) {
    log({ kind: 'import-error', error: describe(e) });
    finishWithoutRun();
    return;
  }
  createEventStream =
    (typeof mod.createEventStream === 'function' && mod.createEventStream) ||
    (mod.default && typeof mod.default.createEventStream === 'function' && mod.default.createEventStream) ||
    (typeof mod.default === 'function' && mod.default) ||
    null;
  if (!createEventStream) {
    log({ kind: 'import-error', error: { t: 'harness', message: 'createEventStream が見つからない', exports: Object.keys(mod) } });
    finishWithoutRun();
    return;
  }
  const clock = await syncClock();
  clockOffset = clock.offset;
  t0Epoch = epoch();
  phase = 'op';
  log({ kind: 'start', t0Epoch, importMs: Math.round(t0Epoch - loadStart), url: urlArg, clockOffset: clock.offset, clockRtt: clock.rtt });
  process.send({ type: 'start', t0Epoch });

  // 窓: 既定では問いの「待つ時間の上限」まで観測を続ける(操作が早く終わっても待つ)。
  // probe.endAfterOp のとき(P58, P60)は、操作が終わったところで窓を閉じる(「ほかには何もしない」ため)。
  let opState = 'running';
  const opP = Promise.resolve()
    .then(() => probe.client(h))
    .then(
      () => {
        opState = 'finished';
        log({ kind: 'mark', note: '操作を終えた' });
      },
      (e) => {
        opState = 'harness-error';
        log({ kind: 'harness-error', where: 'client', error: describe(e) });
      },
    );
  let windowTimer;
  const windowP = new Promise((r) => {
    windowTimer = setTimeout(r, Math.max(0, probe.limitMs - now()));
  });
  if (probe.endAfterOp) await Promise.race([opP, windowP]);
  else await windowP;
  clearTimeout(windowTimer);
  clearAllTimers();
  log({ kind: 'mark', note: '観測の窓を閉じた', opState });

  // ---- 後片付け ----
  phase = 'teardown';
  if (stream && !h.opClosed && probe.teardownClose !== false) h.close(stream, 'teardown');
  await new Promise((r) => setTimeout(r, 50));
  h.sampleReady('teardown');
  h.stopPoll();
  await new Promise((r) => {
    onServerClosed = r;
    process.send({ type: 'op-done' });
  });
  phase = 'after-server-close';
  log({ kind: 'mark', note: '偽サーバーが閉じた' });
  await new Promise((r) => setTimeout(r, 100));
  h.sampleReady('after-server-close');
  finishWithoutRun(true);
}

// IPC を切り、少し待ってから、プロセスを生かしている物を記録する。
// setTimeout の中で setImmediate を挟むのは、待ちに使ったタイマー自身が一覧に出ないようにするため。
function finishWithoutRun(ran = false) {
  process.removeAllListeners('message');
  // IPC の管(PipeWrap)は disconnect の後もしばらく一覧に残ることがある。そのため、
  // 'disconnect' を待ってから 100ms 後に 1 回目を測り、PipeWrap が残っていれば 400ms 後にもう 1 回測る。
  // 2 回目は、子が先に自分で終われば測られない(それ自体が、管がプロセスを生かしていなかった印)。
  const measure = () => {
    phase = 'after-disconnect';
    setTimeout(() => {
      setImmediate(() => {
        const active = process.getActiveResourcesInfo();
        log({ kind: 'resources', ran, active, readyState: stream ? h.readReady() : null });
        if (active.includes('PipeWrap')) {
          setTimeout(() => {
            setImmediate(() => log({ kind: 'resources-later', active: process.getActiveResourcesInfo(), readyState: stream ? h.readReady() : null }));
          }, 400);
        }
      });
    }, 100);
  };
  const doFinish = () => {
    if (!process.connected) return measure();
    process.once('disconnect', measure);
    try {
      process.disconnect();
    } catch {
      measure();
    }
  };
  if (!ran && process.connected) {
    // 部品を動かせなかったとき: 親にサーバーを閉じてもらってから終える
    onServerClosed = doFinish;
    process.on('message', (m) => m && m.type === 'server-closed' && doFinish());
    process.send({ type: 'op-done', noRun: true });
  } else {
    doFinish();
  }
}

main().catch((e) => log({ kind: 'harness-error', where: 'main', error: describe(e) }));
