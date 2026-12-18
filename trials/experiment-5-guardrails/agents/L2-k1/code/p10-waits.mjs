// 二巡目: 一巡目で「読んだだけ」にした待ちの行(再試行・一時停止・onIdle・取消)を動かす。
import { createQueueWith } from './h.mjs';
import { retryDelayMs } from '../target/dist/queue.js';

function fake(options, extra = {}) {
  const attempts = [];
  const timers = [];
  let ids = 0;
  const q = createQueueWith(options, {
    transport: (req) => {
      let resolve, reject;
      const p = new Promise((a, b) => ((resolve = a), (reject = b)));
      const a = { name: decodeURIComponent(req.url.pathname.slice(1)), url: req.url.href, req, resolve, reject, aborted: false };
      req.signal.addEventListener('abort', () => { a.aborted = true; reject(new Error('aborted')); });
      attempts.push(a);
      return p;
    },
    timers: {
      setTimeout: (cb, ms) => { const t = { cb, ms, cleared: false }; timers.push(t); return t; },
      clearTimeout: (t) => { t.cleared = true; },
    },
    retryDelayMs,
    newId: () => `id${ids++}`,
    reportListenerError: () => {},
    ...extra,
  });
  const ev = [];
  q.on('progress', (e) => ev.push(`p:${e.id}:${e.sent}`));
  q.on('done', (e) => ev.push(`d:${e.id}`));
  q.on('failed', (e) => ev.push(`f:${e.id}`));
  const fire = () => { const t = timers.find((x) => !x.cleared && !x.fired); t.fired = true; t.cb(); };
  return { q, attempts, timers, ev, fire };
}
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
const state = (p) => Promise.race([p.then(() => 'resolved'), settle().then(() => 'pending')]);
const ok = { status: 200, statusText: '' };
const s503 = { status: 503, statusText: '' };
const E = 'http://h';
const R = {};
const run = async (name, fn) => { try { R[name] = await fn(); } catch (e) { R[name] = `THREW ${e?.name}: ${e?.message}`; } };

await run('W-14 再送待ち中の cancel', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  const a = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[0].resolve(s503); await settle();
  const before = f.attempts.length;
  f.q.cancel(a);
  return { timerCleared: f.timers[0].cleared, attemptsBefore: before, attemptsAfter: f.attempts.map((x) => x.name), ev: f.ev.filter((e) => !e.startsWith('p:')) };
});

await run('W-20 空にならないときの onIdle(送信中が返らない)', async () => {
  const f = fake({ endpoint: E });
  const id = f.q.add({ name: 'a', data: new Uint8Array(1) });
  const p = f.q.onIdle();
  const s1 = await state(p);
  f.q.cancel(id);
  return { whilePending: s1, afterCancel: await state(p) };
});

await run('W-21 前の同名が停止中の再送待ちで止まると後ろも止まる', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve(s503); await settle();
  f.q.pause(); f.fire(); await settle();
  const paused = f.attempts.length;
  f.q.resume(); f.attempts[1].resolve(ok); await settle();
  return { attemptsWhilePaused: paused, afterResumeAndDone: f.attempts.length };
});

await run('F-21/F-45 停止中に送信中が終わる', async () => {
  const f = fake({ endpoint: E });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.pause();
  const p = f.q.onIdle();
  f.attempts[0].resolve(ok); await settle();
  return { ev: f.ev, onIdle: await state(p) };
});

await run('F-46 pause 3 回 → resume 1 回', async () => {
  const f = fake({ endpoint: E });
  f.q.pause(); f.q.pause(); f.q.pause();
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  const before = f.attempts.length;
  f.q.resume();
  return { before, after: f.attempts.length };
});

await run('F-51 progress だけ未配信のときの onIdle', async () => {
  const f = fake({ endpoint: E });
  const id = f.q.add({ name: 'a', data: new Uint8Array(3) });
  await settle();
  f.attempts[0].req.onProgress(1);
  f.q.cancel(id); // 送信中も待ちもなくなるが、progress は積まれている(取消で捨てられる)
  const p = f.q.onIdle();
  let syncResolved = false; p.then(() => (syncResolved = true));
  await Promise.resolve();
  return { resolvedInFirstMicrotask: syncResolved, eventually: await state(p) };
});

await run('N-01/N-03 停止中の取消・add 直後の pause', async () => {
  const f = fake({ endpoint: E });
  const id = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.pause();
  const startedBeforePause = f.attempts.length;
  f.q.cancel(id);
  return { startedBeforePause, abortedOnCancel: f.attempts[0].aborted };
});

await run('N-02 停止中に同名の前が終わっても後ろを始めない', async () => {
  const f = fake({ endpoint: E });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.pause();
  f.attempts[0].resolve(ok); await settle();
  const paused = f.attempts.length;
  f.q.resume();
  return { whilePaused: paused, afterResume: f.attempts.length };
});

await run('N-15 実行中の resume', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.q.resume();
  return { attempts: f.attempts.length };
});

await run('C-10 リスナーの中で resume', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  let startedInListener = null;
  f.q.on('done', () => { f.q.resume(); startedInListener = f.attempts.length; });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.pause();
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[0].resolve(ok); await settle();
  return { startedInListener };
});

await run('C-06 リスナーが返す Promise が解決しない', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  f.q.on('done', () => new Promise(() => {}));
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  const p = f.q.onIdle();
  f.attempts[0].resolve(ok); await settle();
  f.attempts[1].resolve(ok); await settle();
  return { ev: f.ev.filter((e) => e.startsWith('d:')), onIdle: await state(p) };
});

await run('C-09 done のリスナーで同じ id を cancel', async () => {
  const f = fake({ endpoint: E });
  let threw = null;
  f.q.on('done', (e) => { try { f.q.cancel(e.id); } catch (err) { threw = err.name; } });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve(ok); await settle();
  return { threw, ev: f.ev };
});

await run('C-18 リスナーなしで失敗', async () => {
  const q = createQueueWith({ endpoint: E, retries: 0 }, { transport: () => Promise.resolve({ status: 404, statusText: '' }), timers: { setTimeout, clearTimeout }, retryDelayMs, newId: () => 'x', reportListenerError: (e) => { throw e; } });
  q.add({ name: 'a', data: new Uint8Array(1) });
  return await state(q.onIdle());
});

await run('S-25/V-11 retries 0、途中の 404', async () => {
  const f = fake({ endpoint: E, retries: 0 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve(s503); await settle();
  const g = fake({ endpoint: E, retries: 3 });
  g.q.add({ name: 'a', data: new Uint8Array(1) });
  g.attempts[0].resolve(s503); await settle(); g.fire();
  g.attempts[1].resolve({ status: 404, statusText: '' }); await settle();
  return { retries0: { attempts: f.attempts.length, ev: f.ev.filter((e) => !e.startsWith('p:')) }, midway404: { attempts: g.attempts.length, ev: g.ev.filter((e) => !e.startsWith('p:')) } };
});

await run('F-52 n は項目ごと', async () => {
  const f = fake({ endpoint: E, concurrency: 2, retries: 2 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[0].resolve(s503); await settle();
  f.fire();
  f.attempts[2].resolve(s503); await settle(); // a の 2 回目の失敗
  f.attempts[1].resolve(s503); await settle(); // b の 1 回目の失敗
  return f.timers.map((t) => t.ms);
});

await run('V-17/F-42 別の待ち行列の id、同じ name を 2 つの待ち行列で', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  const g = fake({ endpoint: E, concurrency: 1 });
  const ida = f.q.add({ name: 'a', data: new Uint8Array(1) });
  g.q.add({ name: 'a', data: new Uint8Array(1) });
  g.q.cancel('id0'); // g の id0 は g の項目。f の id と同じ文字列になるので、別の印で試す
  const h = fake({ endpoint: E }, { newId: () => 'unique-h' });
  h.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.cancel('unique-h');
  return { bothStartedSameName: f.attempts.length === 1 && g.attempts.length === 1, fNotAborted: !f.attempts[0].aborted };
});

await run('V-18 試行ごとの URL', async () => {
  const f = fake({ endpoint: 'http://h/up/', retries: 2 });
  f.q.add({ name: 'x y', data: new Uint8Array(1) });
  f.attempts[0].resolve(s503); await settle(); f.fire();
  f.attempts[1].resolve(s503); await settle(); f.fire();
  return f.attempts.map((a) => a.url);
});

await run('V-04/V-05 取消と決着が重なる', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  const a = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.q.add({ name: 'c', data: new Uint8Array(1) });
  f.attempts[0].resolve(ok); // 結果は届いたが #onResult の前
  f.q.cancel(a);
  await settle();
  return { started: f.attempts.map((x) => x.name), ev: f.ev.filter((e) => !e.startsWith('p:')) };
});

console.log(JSON.stringify(R, null, 1));
