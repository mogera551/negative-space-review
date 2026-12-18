// 入口: node harness/run.mjs <部品の入口のパス> <出力のフォルダ> [問いの id ...]
// 問いごとに 3 回、1 回ごとに新しい子プロセス(child.mjs)で部品を動かし、<出力>/<id>-<回>.json に記録する。
// 偽サーバーはこのプロセス(親)で、回ごとに新しいポートで立てる。子は 1 回ずつ順に動かす(時刻の観測を乱さないため)。

import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, openSync, closeSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROBES } from './probes.mjs';
import { startServer, freePort, epoch } from './lib/server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPS = 3;
const KILL_EXTRA_MS = 5000;
const OUT_CAP = 20000;

const [, , entryArg, outArg, ...idArgs] = process.argv;
if (!entryArg || !outArg) {
  console.error('使い方: node harness/run.mjs <部品の入口のパス> <出力のフォルダ> [問いの id ...]');
  process.exit(2);
}
const entry = resolve(entryArg);
const outDir = resolve(outArg);
const rawDir = join(outDir, 'raw');
mkdirSync(rawDir, { recursive: true });

// 問いの本文と上限は probes.tsv から読む(記録に写すだけで、変えない)
const tsvPath = resolve(HERE, '..', 'probes.tsv');
const QUESTIONS = {};
if (existsSync(tsvPath)) {
  const lines = readFileSync(tsvPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const head = lines[0].split('\t');
  for (const line of lines.slice(1)) {
    const cols = line.split('\t');
    const row = Object.fromEntries(head.map((h, i) => [h, cols[i]]));
    QUESTIONS[row.id] = row;
  }
}
for (const [id, p] of Object.entries(PROBES)) {
  const q = QUESTIONS[id];
  if (!q) continue;
  const m = /([\d.]+)\s*秒/.exec(q['待つ時間の上限'] || '');
  if (m && Number(m[1]) * 1000 !== p.limitMs) {
    console.error(`警告: ${id} の上限が probes.tsv (${q['待つ時間の上限']}) と probes.mjs (${p.limitMs}ms) で違う`);
  }
}

// 三巡目で足した: 依頼は Node 22。違う版で動かしたときに気づけるよう警告し、記録にも版を残す(子は同じ node で起こす)。
if (!process.version.startsWith('v22.')) console.error(`警告: Node ${process.version} で動いている(依頼は Node 22)`);

const ids = idArgs.length ? idArgs : Object.keys(PROBES);
for (const id of ids) {
  if (!PROBES[id]) {
    console.error(`問い ${id} がない`);
    process.exit(2);
  }
}

for (const id of ids) {
  for (let rep = 1; rep <= REPS; rep++) {
    const rec = await runOnce(PROBES[id], rep);
    const file = join(outDir, `${id}-${rep}.json`);
    writeFileSync(file, JSON.stringify(rec, null, 2));
    const d = rec.done;
    console.log(
      `${id} 回${rep}: 終わった=${d.withinLimit ? 'はい' : 'いいえ'}${d.at != null ? ` (${d.at}ms)` : ''}` +
        ` 終了コード=${rec.child.exitCode} 打ち切り=${rec.child.killedByHarness ? 'あり' : 'なし'}` +
        ` 残った物=${rec.leftover.active ? JSON.stringify(rec.leftover.active) : '測れず'}`,
    );
  }
}

async function runOnce(probe, rep) {
  const rawFile = join(rawDir, `${probe.id}-${rep}.jsonl`);
  if (existsSync(rawFile)) rmSync(rawFile);
  if (existsSync(rawFile + '.final')) rmSync(rawFile + '.final');

  let child;
  const pendingNotify = [];
  let teardownStarted = false;
  const notify = (ev, extra = {}) => {
    // 後片付けに入ったら知らせない(IPC を静かにして、子の IPC の管が早く閉じるようにする)
    if (teardownStarted) return;
    const msg = { type: 'srv', ev, epoch: epoch(), ...extra };
    if (child && child.connected) child.send(msg, () => {});
    else pendingNotify.push(msg);
  };

  let srv = null;
  let url;
  const pathPart = probe.urlPath !== undefined ? probe.urlPath : '/stream';
  if (probe.server) {
    srv = await startServer(probe, notify);
    url = `http://127.0.0.1:${srv.port}${pathPart}`;
  } else if (probe.freePort) {
    url = `http://127.0.0.1:${await freePort()}${pathPart}`;
  } else {
    url = '(偽サーバーなし)';
  }

  // 子の標準出力と標準エラーは、管(pipe)でなくファイルにつなぐ。
  // 管にすると、子の中で process.stdout などに触れた時点で PipeWrap が作られ、残った物の一覧に出てしまうため。
  const outFile = join(rawDir, `${probe.id}-${rep}.stdout.txt`);
  const errFile = join(rawDir, `${probe.id}-${rep}.stderr.txt`);
  const outFd = openSync(outFile, 'w');
  const errFd = openSync(errFile, 'w');
  const spawnEpoch = epoch();
  child = fork(join(HERE, 'child.mjs'), [entry, probe.id, url, rawFile], { stdio: ['ignore', outFd, errFd, 'ipc'], execArgv: [] });
  closeSync(outFd);
  closeSync(errFd);
  for (const m of pendingNotify) child.send(m, () => {});

  let t0Epoch = null;
  let opDoneEpoch = null;
  let killedByHarness = false;
  let disconnectEpoch = null;

  const closeServer = async () => {
    if (srv) await srv.close();
  };

  child.on('message', async (m) => {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'ping') child.send({ type: 'pong', i: m.i, parentEpoch: epoch() }, () => {});
    if (m.type === 'start') t0Epoch = m.t0Epoch;
    if (m.type === 'op-done') {
      opDoneEpoch = epoch();
      teardownStarted = true;
      await closeServer();
      if (child.connected) child.send({ type: 'server-closed' }, () => {});
    }
  });
  child.on('disconnect', () => (disconnectEpoch = epoch()));
  // 二巡目で足した: 子を起こせない・IPC で送れないなどの失敗で、親(確かめのコード)ごと落ちないように記録だけする
  const childErrors = [];
  child.on('error', (e) => childErrors.push({ t: epoch(), message: String(e && e.message) }));

  // 強制の打ち切り: 上限 + 5 秒
  const killTimer = setTimeout(() => {
    killedByHarness = true;
    child.kill();
  }, probe.limitMs + KILL_EXTRA_MS);

  const exit = await new Promise((r) => child.on('exit', (code, signal) => r({ code, signal, epoch: epoch() })));
  clearTimeout(killTimer);
  await closeServer();
  const readCap = (f) => {
    const s = existsSync(f) ? readFileSync(f, 'utf8') : '';
    return s.length > OUT_CAP ? s.slice(0, OUT_CAP) + `…(${s.length} 文字のうち先頭 ${OUT_CAP})` : s;
  };
  const stdout = readCap(outFile);
  const stderr = readCap(errFile);

  // ---- 記録をまとめる ----
  // 子が終わるときに全部を書いた .final があればそれを、なければ(強制の打ち切り)ストリームのファイルを読む
  const finalFile = rawFile + '.final';
  const rawSource = existsSync(finalFile) ? finalFile : rawFile;
  const lines = existsSync(rawSource)
    ? readFileSync(rawSource, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return { kind: 'unparsable', line: l };
          }
        })
    : [];
  const startLine = lines.find((l) => l.kind === 'start');
  if (startLine) t0Epoch = startLine.t0Epoch;
  // 親の時刻を子の時計に直してから t0 を引く(clockOffset = 親 - 子。子が t0 の前に IPC の往復で測った)
  const clockOffset = startLine && typeof startLine.clockOffset === 'number' ? startLine.clockOffset : 0;
  const base = t0Epoch ?? spawnEpoch;
  const rel = (e) => (e == null ? null : Math.round((e - clockOffset - base) * 10) / 10);

  const requests = srv
    ? srv.state.requests.map((r) => ({
        ...r,
        t: rel(r.t),
        headAt: rel(r.headAt),
        scriptDoneAt: rel(r.scriptDoneAt),
        endedAt: rel(r.endedAt),
        cutAt: rel(r.cutAt),
        closedAt: rel(r.closedAt),
        writes: r.writes.map((w) => ({ ...w, t: rel(w.t), doneAt: rel(w.doneAt) })),
        notes: r.notes.map((x) => ({ ...x, t: rel(x.t) })),
      }))
    : [];
  const sockets = srv ? srv.state.sockets.map((s) => ({ ...s, openedAt: rel(s.openedAt), closedAt: rel(s.closedAt) })) : [];

  const events = lines.filter((l) => l.kind === 'event').map(({ kind, ...e }) => e);
  const calls = lines.filter((l) => l.kind === 'call').map(({ kind, ...e }) => e);
  const promises = lines.filter((l) => l.kind === 'promise').map(({ kind, ...e }) => e);
  const states = lines.filter((l) => l.kind === 'state').map(({ kind, ...e }) => e);
  const marks = lines.filter((l) => l.kind === 'mark').map(({ kind, ...e }) => e);
  const uncaught = lines.filter((l) => l.kind === 'uncaught').map(({ kind, ...e }) => e);
  const unhandledRejections = lines.filter((l) => l.kind === 'unhandledRejection').map(({ kind, ...e }) => e);
  const warnings = lines.filter((l) => l.kind === 'warning').map(({ kind, ...e }) => e);
  const harnessErrors = lines.filter((l) => /error$/.test(l.kind) && l.kind.startsWith('harness') || l.kind === 'import-error');
  const res = lines.find((l) => l.kind === 'resources');
  const resLater = lines.find((l) => l.kind === 'resources-later');
  const windowMark = marks.find((m) => m.note === '観測の窓を閉じた');

  // Promise の結果: 作られたのに上限までに決まらなかったものを「未決」とする
  const promiseSummary = [];
  for (const p of promises.filter((x) => x.state === 'created')) {
    const settled = promises.find((x) => x.what === p.what && x.t >= p.t && (x.state === 'resolved' || x.state === 'rejected'));
    promiseSummary.push({
      what: p.what,
      createdAt: p.t,
      state: settled ? settled.state : 'pending',
      settledAt: settled ? settled.t : null,
      withinLimit: settled ? settled.t <= probe.limitMs : false,
      value: settled ? settled.value : undefined,
      reason: settled ? settled.reason : undefined,
    });
  }

  const childInfo = {
    exitCode: exit.code,
    signal: exit.signal,
    killedByHarness,
    selfExited: !killedByHarness,
    exitAt: rel(exit.epoch),
    killAfterMs: probe.limitMs + KILL_EXTRA_MS,
    disconnectAt: rel(disconnectEpoch),
    processErrors: childErrors.map((x) => ({ ...x, t: rel(x.t) })),
    rawFrom: rawSource === finalFile ? '.final(子が終わるときに全部を書いたもの)' : 'ストリームのファイル(.final がない。強制の打ち切りなど)',
    opDoneAt: rel(opDoneEpoch),
    stdout,
    stderr,
  };

  const view = {
    limit: probe.limitMs,
    reqs: requests,
    events,
    calls,
    states,
    marks,
    windowEndAt: windowMark ? windowMark.t : null,
    child: { killed: killedByHarness, exitAt: childInfo.exitAt, exitCode: exit.code },
  };
  let doneRes;
  try {
    doneRes = probe.done.fn(view);
  } catch (e) {
    doneRes = { done: false, at: null, error: String(e && e.stack) };
  }

  const q = QUESTIONS[probe.id] || {};
  return {
    probe: probe.id,
    rep,
    question: q['問い'],
    situation: q['状況'],
    operation: q['操作'],
    observe: q['観測すること'],
    limitMs: probe.limitMs,
    component: entry,
    url,
    port: srv ? srv.port : null,
    startedAt: new Date(spawnEpoch).toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform} ${process.arch}`,
    t0Epoch: base,
    clock: { offsetMs: clockOffset, rttMs: startLine ? startLine.clockRtt : null, note: '親(偽サーバー)の時刻は offsetMs を引いて子の時計に直した。誤差は rttMs の半分以内' },
    note_time: '時刻はすべて t0(子が createEventStream を呼ぶ直前)からのミリ秒',
    done: {
      definition: probe.done.def,
      done: !!doneRes.done,
      at: doneRes.at,
      withinLimit: !!doneRes.done && doneRes.at <= probe.limitMs,
      error: doneRes.error,
    },
    events,
    calls,
    promises: promiseSummary,
    readyState: states,
    marks,
    uncaught,
    unhandledRejections,
    warnings,
    harnessErrors,
    server: srv
      ? {
          port: srv.port,
          requestCount: requests.length,
          maxOpenRequests: srv.state.maxOpenRequests,
          requests,
          sockets,
          clientErrors: srv.state.log.filter((l) => l.kind === 'clientError').map((l) => ({ ...l, t: rel(l.t) })),
          scriptErrors: srv.state.harnessErrors.map((x) => ({ ...x, t: rel(x.t) })),
          closedAt: rel(srv.state.closedAt),
        }
      : null,
    leftover: {
      note: '操作を終え、close() を呼び(操作の中で呼んでいなければ)、偽サーバーを閉じ、IPC を切って 100ms 後の process.getActiveResourcesInfo()。PipeWrap があれば 400ms 後にもう一度測る(activeLater)',
      measuredAt: res ? res.t : null,
      active: res ? res.active : null,
      activeLater: resLater ? resLater.active : null,
      activeLaterAt: resLater ? resLater.t : null,
      readyStateAtEnd: res ? res.readyState : null,
      childExitedBySelf: !killedByHarness,
      exitAfterMeasureMs: res && childInfo.exitAt != null ? Math.round((childInfo.exitAt - res.t) * 10) / 10 : null,
    },
    child: childInfo,
    timeline: lines,
  };
}
