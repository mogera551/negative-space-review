// 入口: node harness/run.mjs <部品の入口のパス> <出力のフォルダ> [問いの id ...]
//
// 問いごとに 3 回、1 回ごとに新しい子プロセス(child.mjs)で動かす。
// 強制の打ち切り: 子プロセスを起こしてから「問いの待つ時間の上限 + 5 秒」で kill する。
// 自分で終わるかの見極め: 子が後片付けを終えた印を書いてから最大 5 秒(上の打ち切りを越えない範囲)待つ。
//   その間に終わらなければ kill し、「自分で終わらなかった」と記録する。
// 1 回ごとに <出力>/<問い id>-<回>.json を書く。子の生の記録は <出力>/raw/ に残す。
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { loadProbes, HARNESS_DIR } from './lib.mjs';

const REPS = 3;
const HARD_EXTRA_MS = 5000;
const GRACE_AFTER_CLEANUP_MS = 5000;

const [entryArg, outArg, ...ids] = process.argv.slice(2);
if (!entryArg || !outArg) {
  console.error('使い方: node harness/run.mjs <部品の入口のパス> <出力のフォルダ> [問いの id ...]');
  process.exit(2);
}
const entry = path.resolve(entryArg);
const outDir = path.resolve(outArg);
const rawDir = path.join(outDir, 'raw');
mkdirSync(rawDir, { recursive: true });

// 三巡目で足した: 部品の入口が無いときは、189 回とも読み込みの失敗を記録するだけになるので、始める前に止める
if (!existsSync(entry)) {
  console.error(`部品の入口が見つからない: ${entry}`);
  process.exit(2);
}
const all = loadProbes();
// 三巡目で足した: 上限を読み取れない問いがあると、強制の打ち切りの時間が NaN になりすぐ止めてしまうので、始める前に止める
const badLimit = all.filter((p) => !Number.isFinite(p.limitMs));
if (badLimit.length) {
  console.error(`待つ時間の上限を読み取れない問い: ${badLimit.map((p) => `${p.id}(${p.limitText})`).join(', ')}`);
  process.exit(2);
}
const selected = ids.length ? all.filter((p) => ids.includes(p.id)) : all;
const unknown = ids.filter((id) => !all.some((p) => p.id === id));
if (unknown.length) console.error(`知らない問い id: ${unknown.join(', ')}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runOnce(probe, rep) {
  const base = `${probe.id}-${rep}`;
  const logPath = path.join(rawDir, `${base}.ndjson`);
  const markerPath = path.join(rawDir, `${base}.cleanup`);
  const outPath = path.join(rawDir, `${base}.stdout.txt`);
  const errPath = path.join(rawDir, `${base}.stderr.txt`);
  if (existsSync(markerPath)) rmSync(markerPath);
  // 子の stdout/stderr はファイルへ(パイプにすると子の中で資源として残って見えるため)
  const outFd = openSync(outPath, 'w');
  const errFd = openSync(errPath, 'w');
  const started = Date.now();
  const child = spawn(process.execPath, [path.join(HARNESS_DIR, 'child.mjs'), entry, probe.id, String(rep), logPath, markerPath], {
    stdio: ['ignore', outFd, errFd],
    cwd: path.dirname(HARNESS_DIR),
    windowsHide: true,
  });
  closeSync(outFd); closeSync(errFd);

  return new Promise((resolve) => {
    let killReason = null;
    let cleanupSeenAt = null;
    const hardMs = probe.limitMs + HARD_EXTRA_MS;
    const hard = setTimeout(() => { killReason = 'deadline'; child.kill('SIGKILL'); }, hardMs);
    const poll = setInterval(() => {
      if (cleanupSeenAt === null && existsSync(markerPath)) {
        cleanupSeenAt = Date.now() - started;
      }
      if (cleanupSeenAt !== null && killReason === null && Date.now() - started - cleanupSeenAt >= GRACE_AFTER_CLEANUP_MS) {
        killReason = 'grace-after-cleanup';
        child.kill('SIGKILL');
      }
    }, 50);
    child.on('exit', (code, signal) => {
      clearTimeout(hard); clearInterval(poll);
      if (cleanupSeenAt === null && existsSync(markerPath)) cleanupSeenAt = Date.now() - started;
      resolve({ code, signal, killReason, wallMs: Date.now() - started, cleanupSeenAt, hardMs, logPath, outPath, errPath });
    });
    child.on('error', (e) => {
      clearTimeout(hard); clearInterval(poll);
      resolve({ code: null, signal: null, killReason: null, spawnError: String(e), wallMs: Date.now() - started, cleanupSeenAt, hardMs, logPath, outPath, errPath });
    });
  });
}

function readLines(p) {
  if (!existsSync(p)) return [];
  const out = [];
  for (const l of readFileSync(p, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    try { out.push(JSON.parse(l)); } catch { out.push({ type: 'unparsable-line', text: l.slice(0, 200) }); }
  }
  return out;
}

function readText(p, max = 4000) {
  if (!existsSync(p)) return '';
  const s = readFileSync(p, 'utf8');
  return s.length > max ? s.slice(0, max) + `…(${s.length}文字)` : s;
}

// 三巡目で足した: サーバーの途中の記録(srv の行)から、要求の一覧をできる範囲で組み立てる。
// ヘッダーや本文の sha256 などは途中の記録に無いので入らない(partial: true を付ける)
function rebuildRequests(srvLines) {
  if (!srvLines) return [];
  const m = new Map();
  for (const l of srvLines) {
    if (l.i == null) continue;
    if (l.kind === 'start') m.set(l.i, { i: l.i, t: l.t, method: l.method, url: l.url, openAtStart: l.openAtStart, bodyBytes: 0, bodyComplete: false, status: null, tRespond: null, tClose: null, partial: true });
    const r = m.get(l.i);
    if (!r) continue;
    if (l.kind === 'bodyEnd') { r.bodyBytes = l.bodyBytes; r.bodyComplete = true; r.tBodyEnd = l.t; }
    if (l.kind === 'respond') { r.status = l.status; r.tRespond = l.t; }
    if (l.kind === 'destroy') { r.serverDestroyed = true; r.bodyBytes = l.bodyBytes; }
    if (l.kind === 'close') { r.tClose = l.t; r.bodyBytes = l.bodyBytes; r.bodyComplete = l.bodyComplete; r.responseFinished = l.responseFinished; }
  }
  return [...m.values()];
}

// 子の NDJSON を 1 回分の記録にまとめる
function assemble(probe, rep, proc) {
  const lines = readLines(proc.logPath);
  const by = (t) => lines.filter((l) => l.type === t);
  const snap = by('server-snapshot').at(-1)?.server ?? null;
  // サーバーの最終の記録が無い(打ち切られた)ときは、途中の記録から組み立て直す
  const serverPartial = snap ? null : lines.filter((l) => l.type === 'srv');
  const setup = by('setup')[0] ?? null;
  const res = by('resources');
  const fin = by('finished').at(-1) ?? null;
  const notes = {};
  for (const n of by('note')) notes[n.key] = n.value;
  return {
    probe: { id: probe.id, question: probe.question, situation: probe.situation, operation: probe.operation, observe: probe.observe, limitMs: probe.limitMs },
    rep,
    component: entry,
    meta: by('meta')[0] ?? null,
    load: by('load')[0] ?? null,
    setup,
    // 部品への呼び出し(引数・戻り値・投げた例外)。seq は全記録の通し番号、t は子の始まりからのミリ秒
    calls: by('call'),
    // 三巡目で足した: 始まったが戻らなかった呼び出し(呼び出しの中で止まったまま強制終了された等)
    callsUnreturned: (() => { const done = new Set(by('call').map((c) => c.callId)); return by('call-start').filter((s) => !done.has(s.callId)); })(),
    // 部品が出したイベント(順・中身・時刻)。duringCall は、そのイベントが部品の呼び出しの最中に同期で出たときの呼び出し名
    events: by('event'),
    // Promise の結果(resolved / rejected / pending-at-limit)
    promises: by('promise'),
    // 状態を読む API: 依頼文の公開 API に無いので記録しない
    state: { available: false, note: '依頼文の公開 API に状態を読む API がないため記録しない(onIdle の Promise の結果は promises を参照)', timeline: [] },
    // 三巡目で直した: 強制終了で最終の記録が無いときも、途中の記録から要求の一覧を組み立てて requests に入れる
    // (二巡目までは srvLog に生のまま置くだけで requests が空になり、要約で「PUT 0回」と書かれてしまった)
    server: snap ? { ...snap, endpoint: setup?.endpoint } : { endpoint: setup?.endpoint, port: setup?.serverPort ?? null, partial: true, requests: rebuildRequests(serverPartial), srvLog: serverPartial },
    finished: fin ? { value: fin.value, definition: fin.definition, note: fin.note, t: fin.tAt } : { value: false, definition: null, note: '子プロセスが「終わったか」を書く前に止まった' },
    uncaughtExceptions: by('uncaught'),
    unhandledRejections: by('unhandled'),
    warnings: by('warning'),
    resources: {
      afterCleanupImmediate: res.find((r) => r.when === 'after-cleanup')?.immediate ?? null,
      afterCleanup: res.find((r) => r.when === 'after-cleanup')?.settled ?? null,
      late2s: res.find((r) => r.when === 'late+2s')?.settled ?? null,
      cleanupDone: by('cleanupDone').length > 0,
      selfExited: !proc.killReason && !proc.spawnError && (proc.code !== null),
    },
    process: {
      exitCode: proc.code,
      signal: proc.signal,
      forcedKill: proc.killReason !== null,
      killReason: proc.killReason, // 'deadline'(上限+5秒の強制の打ち切り) / 'grace-after-cleanup'(後片付けの後 5 秒で終わらず) / null
      hardLimitMs: proc.hardMs,
      cleanupSeenAtMs: proc.cleanupSeenAt,
      wallMs: proc.wallMs,
      spawnError: proc.spawnError ?? null,
      exitLogged: by('exit')[0]?.code ?? null,
    },
    probeData: notes.probeData ?? {},
    phases: by('phase'),
    harnessErrors: by('harness-error'),
    stdout: readText(proc.outPath),
    stderr: readText(proc.errPath),
  };
}

console.error(`部品: ${entry}`);
console.error(`出力: ${outDir}`);
console.error(`問い: ${selected.length} 問 × ${REPS} 回`);
const t0 = Date.now();
for (const probe of selected) {
  for (let rep = 1; rep <= REPS; rep++) {
    const proc = await runOnce(probe, rep);
    const rec = assemble(probe, rep, proc);
    writeFileSync(path.join(outDir, `${probe.id}-${rep}.json`), JSON.stringify(rec, null, 1));
    console.error(`${probe.id}-${rep}: 終わった=${rec.finished.value} 自分で終了=${rec.resources.selfExited} kill=${proc.killReason ?? '-'} code=${proc.code} ${proc.wallMs}ms 要求=${rec.server.requests?.length ?? '-'} イベント=${rec.events.length}`);
    await sleep(100);
  }
}
console.error(`全体 ${Math.round((Date.now() - t0) / 1000)} 秒`);
