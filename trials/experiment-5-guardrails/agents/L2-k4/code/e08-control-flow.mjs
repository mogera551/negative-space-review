// 制御の流れ: pause/resume/cancel/onIdle/リスナーの再入。公開 API と差し替え口の両方。
import { createUploadQueue, createUploadQueueWith, httpServer, record, race, delay, fastDeps } from './lib.mjs';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); });
let mode = 200;
const srv = await httpServer((req, res, i) => { req.resume(); req.on('end', () => setTimeout(() => { res.writeHead(typeof mode === 'function' ? mode(i) : mode); res.end(); }, 30)); });
const data = () => new Uint8Array(10);
const out = (...a) => console.log(...a);

// F-02: add の直後に pause → 始まらない
{ const q = createUploadQueue({ endpoint: srv.url }); const b = srv.reqs.length; q.add({ name: 'a', data: data() }); q.pause(); await delay(100); out('F-02 add;pause -> requests', srv.reqs.length - b); }
// V-23: add; pause; resume を同期で → 始まるか
{ const q = createUploadQueue({ endpoint: srv.url }); const b = srv.reqs.length; q.add({ name: 'a', data: data() }); q.pause(); q.resume(); await q.onIdle(); out('V-23 add;pause;resume -> requests', srv.reqs.length - b); }
// F-10 / F-11 / F-51
{ const q = createUploadQueue({ endpoint: srv.url }); const p1 = q.onIdle(), p2 = q.onIdle(); out('F-10 empty onIdle', await race(p1, 50), 'F-11 same promise?', p1 === p2, 'F-51 value', await p1); }
// F-13: onIdle の後に add したファイルも待つ
{ const q = createUploadQueue({ endpoint: srv.url }); const ev = record(q); q.add({ name: 'a', data: data() }); const p = q.onIdle(); q.add({ name: 'b', data: data() }); await p; out('F-13 terminal before onIdle resolved:', ev.filter((e) => e[0] !== 'progress').length); }
// F-14 / C-24: pause 中、待機中は空で試行中だけ → 終われば解決
{ const q = createUploadQueue({ endpoint: srv.url }); q.add({ name: 'a', data: data() }); await delay(5); q.pause(); out('F-14 paused, only in-flight -> onIdle', await race(q.onIdle(), 1000)); }
// F-15: 同期の cancel 2 回 → failed 1 回
{ const q = createUploadQueue({ endpoint: srv.url }); const ev = record(q); const id = q.add({ name: 'a', data: data() }); q.cancel(id); q.cancel(id); await q.onIdle(); out('F-15 / W-17 events', JSON.stringify(ev), 'requests none?'); }
// C-10: progress のリスナーで自分を cancel
{ const q = createUploadQueue({ endpoint: srv.url }); const ev = record(q); const id = q.add({ name: 'a', data: new Uint8Array(300000) }); q.on('progress', () => q.cancel(id)); await q.onIdle(); out('C-10 events', JSON.stringify(ev.map((e) => e.slice(0, 3)))); }
// W-10 / V-13: 5xx の後の再送待ちで取消 → AbortError
{ mode = 500; const q = createUploadQueue({ endpoint: srv.url }); const ev = record(q); const b = srv.reqs.length; const id = q.add({ name: 'a', data: data() }); await delay(150); q.cancel(id); const r = await race(q.onIdle(), 2000); out('W-10/V-13', r, 'requests', srv.reqs.length - b, JSON.stringify(ev.filter((e) => e[0] !== 'progress'))); mode = 200; }
// W-12: 再送待ちの間に pause → resume → 明けたら送り直す
{ mode = (i) => 500; const q = createUploadQueueWith({ endpoint: srv.url, retries: 1 }, fastDeps({ retryDelayMs: () => 200 })); const ev = record(q); const b = srv.reqs.length; q.add({ name: 'a', data: data() }); await delay(100); q.pause(); q.resume(); const r = await race(q.onIdle(), 2000); out('W-12', r, 'attempts', srv.reqs.length - b); mode = 200; }
// W-11 / V-08 / N-27: 再送保留を取消 → pause 中なので次は始まらない、onIdle は解決
{ mode = (i) => 500; const q = createUploadQueueWith({ endpoint: srv.url, retries: 1, concurrency: 1 }, fastDeps({ retryDelayMs: () => 50 })); const ev = record(q); const b = srv.reqs.length; const id = q.add({ name: 'a', data: data() }); q.add({ name: 'b', data: data() }); await delay(60); q.pause(); await delay(150); const before = srv.reqs.length - b; q.cancel(id); const r = await race(q.onIdle(), 300); out('V-08 attempts before cancel', before, 'after cancel', srv.reqs.length - b, 'onIdle', r); q.resume(); await q.onIdle(); mode = 200; }
// C-16: 最後の done のリスナーの中で onIdle()
{ const q = createUploadQueue({ endpoint: srv.url }); let p; q.on('done', () => { p = q.onIdle(); }); q.add({ name: 'a', data: data() }); await q.onIdle(); out('C-16 onIdle called in last done listener ->', await race(p, 100)); }
// C-12: failed のリスナーで add → onIdle はまだ
{ mode = 404; const q = createUploadQueue({ endpoint: srv.url }); let added = false; const ev = record(q); q.on('failed', () => { if (!added) { added = true; mode = 200; q.add({ name: 'b', data: data() }); } }); q.add({ name: 'a', data: data() }); await q.onIdle(); out('C-12 terminal at onIdle', ev.filter((e) => e[0] !== 'progress').map((e) => e[0]).join(',')); mode = 200; }
// C-03: 最後の done のリスナーが例外 → onIdle は解決するか(既定の報告口: uncaughtException)
{ const q = createUploadQueue({ endpoint: srv.url }); q.on('done', () => { throw new Error('boom'); }); q.add({ name: 'a', data: data() }); out('C-03 onIdle', await race(q.onIdle(), 1000)); }
// C-02: Error でない値
{ const q = createUploadQueue({ endpoint: srv.url }); const got = []; const h = (e) => got.push(e); process.removeAllListeners('uncaughtException'); process.on('uncaughtException', h); q.on('done', () => { throw undefined; }); q.add({ name: 'a', data: data() }); await q.onIdle(); await delay(10); out('C-02 rethrown value:', got.map((x) => String(x))); process.removeAllListeners('uncaughtException'); process.on('uncaughtException', (e) => console.log('UNCAUGHT', e?.name, e?.message)); }
// N-11: pause()/on()/onIdle() の中で通知や開始がないか(同期区間で数える)
{ const q = createUploadQueue({ endpoint: srv.url }); let n = 0; q.on('done', () => n++); q.add({ name: 'a', data: data() }); await delay(5); const b = srv.reqs.length; q.pause(); q.on('done', () => {}); q.onIdle(); q.resume(); out('N-11 sync starts/notifications in pause/on/onIdle/resume:', srv.reqs.length - b, n); await q.onIdle(); }
// N-14: 通知の後に登録したリスナーに過去を届けない
{ const q = createUploadQueue({ endpoint: srv.url }); q.add({ name: 'a', data: data() }); await q.onIdle(); let n = 0; q.on('done', () => n++); await delay(20); out('N-14 replay count', n); }
// C-09 / C-08
{ const q = createUploadQueue({ endpoint: srv.url }); let same, thisv = 'unset'; let first; q.on('done', function (e) { first = e; e.mutated = true; thisv = this; }); q.on('done', (e) => { same = e === first && e.mutated; }); q.add({ name: 'a', data: data() }); await q.onIdle(); out('C-09 same object & mutation visible', same, 'C-08 this', thisv); }
// N-25
{ const q = createUploadQueue({ endpoint: srv.url }); out('N-25 keys', Object.keys(q).join(','), 'frozen', Object.isFrozen(q)); }
// N-24
{ const q = createUploadQueue({ endpoint: srv.url }); out('N-24 onIdle(arg)', await race(q.onIdle(AbortSignal.abort()), 50)); }
await srv.close();
process.exit(0);
