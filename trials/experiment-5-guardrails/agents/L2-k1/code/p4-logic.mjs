// 偽の送り手と偽の時計で、待ち行列の論理を確かめる。
import { createQueueWith, defaultInternals, sleep } from './h.mjs';
import { retryDelayMs } from '../target/dist/queue.js';

function fake(options, extra = {}) {
  const attempts = [];
  const timers = [];
  let ids = 0;
  const listenerErrors = [];
  const q = createQueueWith(options, {
    transport: (req) => {
      let resolve, reject;
      const p = new Promise((a, b) => ((resolve = a), (reject = b)));
      const a = { name: decodeURIComponent(req.url.pathname.slice(1)), req, resolve, reject, aborted: false };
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
    reportListenerError: (e) => listenerErrors.push(e),
    ...extra,
  });
  const ev = [];
  q.on('progress', (e) => ev.push(`p:${e.id}:${e.sent}/${e.total}`));
  q.on('done', (e) => ev.push(`d:${e.id}`));
  q.on('failed', (e) => ev.push(`f:${e.id}:${e.error?.message}`));
  const fire = () => { const t = timers.find((x) => !x.cleared && !x.fired); t.fired = true; t.cb(); };
  return { q, attempts, timers, ev, fire, listenerErrors };
}
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
const E = 'http://h';
const R = {};
const run = async (name, fn) => { try { R[name] = await fn(); } catch (e) { R[name] = `THREW ${e?.name}: ${e?.message}`; } };

await run('V-03 done リスナーで pause', async () => {
  const f = fake({ endpoint: E, concurrency: 1 });
  f.q.on('done', () => f.q.pause());
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  return { attemptsStarted: f.attempts.map((a) => a.name) };
});

await run('V-06 done が未配信のうちに cancel', async () => {
  const f = fake({ endpoint: E });
  const id = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await Promise.resolve(); await Promise.resolve(); // 結果は届いたが、まだ配っていない時点を狙う
  // 結果処理は then 2 段の後。数段進めて、done が積まれた直後(配る前)に cancel する
  let cancelledAt = null;
  for (let i = 0; i < 6 && cancelledAt === null; i++) {
    if (f.ev.length === 0 || !f.ev.some((e) => e.startsWith('d:'))) { await Promise.resolve(); }
  }
  f.q.cancel(id);
  await settle();
  return f.ev;
});

await run('C-22 progress リスナーで、done が同じ列に積まれた別項目を cancel', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  let ids = [];
  f.q.on('progress', (e) => { if (e.id === ids[0] && e.sent === 1) f.q.cancel(ids[1]); });
  ids.push(f.q.add({ name: 'a', data: new Uint8Array(1) }));
  ids.push(f.q.add({ name: 'b', data: new Uint8Array(1) }));
  await settle();
  f.ev.length = 0;
  // 同じ契機で a の進みと b の成功を起こす
  f.attempts[0].req.onProgress(1);
  f.attempts[1].resolve({ status: 200, statusText: '' });
  await settle();
  return f.ev;
});

await run('F-16 0 バイトの送り直し', async () => {
  const f = fake({ endpoint: E, retries: 1 });
  f.q.add({ name: 'a', data: new Uint8Array(0) });
  f.attempts[0].resolve({ status: 503, statusText: '' });
  await settle(); f.fire();
  f.attempts[1].resolve({ status: 200, statusText: '' });
  await settle();
  return f.ev;
});

await run('F-23 同じ name だけが残るときの PQ-21', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  await settle();
  return { activeAttempts: f.attempts.length, unfinished: 2, minConcUnfinished: 2 };
});

await run('F-24 同じ name の 2 項目で、done の後に name の試行が増える', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  return { attemptsOfNameA: f.attempts.length, ev: f.ev.filter((e) => !e.startsWith('p:')) };
});

await run('F-26 前が取消・失敗で終わると後ろが始まる', async () => {
  const f = fake({ endpoint: E, concurrency: 2 });
  const a = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.cancel(a);
  const n1 = f.attempts.length;
  f.attempts[1].resolve({ status: 404, statusText: '' });
  await settle();
  return { afterCancel: n1, afterFail: f.attempts.length };
});

await run('F-18/F-47/N-02 一時停止中の取消・同名の先行の終わり', async () => {
  const f = fake({ endpoint: E, concurrency: 1, retries: 1 });
  const a = f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 503, statusText: '' });
  await settle();
  f.q.pause();
  f.fire(); // 一時停止中に満了 → retryDue
  const beforeCancel = f.attempts.length;
  f.q.cancel(a); // F-47: 枠は空くが次は始めない
  await settle();
  const afterCancel = f.attempts.length;
  f.q.resume();
  return { beforeCancel, afterCancel, afterResume: f.attempts.length };
});

await run('F-49/F-20/V-15 一時停止中の時間切れ、resume 時に未満了の再送待ち', async () => {
  const f = fake({ endpoint: E, concurrency: 2, retries: 2 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.q.add({ name: 'c', data: new Uint8Array(1) });
  f.q.pause();
  const te = new Error('t'); te.name = 'TimeoutError';
  f.attempts[0].reject(te);
  f.attempts[1].reject(te);
  await settle();
  f.fire(); // a は満了(retryDue)、b は未満了
  f.q.resume();
  const afterResume = f.attempts.map((x) => x.name);
  f.fire(); // b 満了
  return { afterResume, afterBFire: f.attempts.map((x) => x.name) };
});

await run('C-13/C-23 リスナーで onIdle、例外の投げ直しと onIdle の順', async () => {
  const order = [];
  const f = fake({ endpoint: E }, { reportListenerError: (e) => queueMicrotask(() => order.push('rethrow')) });
  let inner;
  f.q.on('done', () => { inner = f.q.onIdle().then(() => order.push('innerIdle')); throw new Error('x'); });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  const outer = f.q.onIdle().then(() => order.push('outerIdle'));
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  return order;
});

await run('C-21 failed リスナーで同じ name を add', async () => {
  const f = fake({ endpoint: E, retries: 0 });
  f.q.on('failed', () => f.q.add({ name: 'a', data: new Uint8Array(1) }));
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 404, statusText: '' });
  await settle();
  return { attempts: f.attempts.length, idle: await Promise.race([f.q.onIdle().then(() => 'r'), settle().then(() => 'p')]) };
});

await run('C-24 リスナーの中で on(unknown)', async () => {
  const f = fake({ endpoint: E });
  const called = [];
  f.q.on('done', () => f.q.on('unknown', () => {}));
  f.q.on('done', () => called.push('second'));
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  return { called, errors: f.listenerErrors.map((e) => e.name) };
});

await run('C-16 リスナーどうしで同じオブジェクト', async () => {
  const f = fake({ endpoint: E });
  const seen = [];
  f.q.on('done', (e) => { e.id = 'mutated'; });
  f.q.on('done', (e) => seen.push(e.id));
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  return seen;
});

await run('F-44/N-06 Error でない失敗・送り手の同期例外', async () => {
  let n = 0;
  const f = fake({ endpoint: E, retries: 0 }, {
    transport: () => { n++; if (n === 1) return Promise.reject(undefined); throw 'boom'; },
  });
  const sync = [];
  f.q.on('failed', () => sync.push('listener'));
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  sync.push('after add');
  await settle();
  return { order: sync, ev: f.ev.filter((e) => e.startsWith('f:')) };
});

await run('S-29 送り直しの回数が大きいときの待ち時間', async () => [retryDelayMs(1), retryDelayMs(6), retryDelayMs(7), retryDelayMs(2000)]);

await run('V-13/C-11 done リスナーで add すると onIdle が待つ', async () => {
  const f = fake({ endpoint: E });
  let once = true;
  f.q.on('done', () => { if (once) { once = false; f.q.add({ name: 'b', data: new Uint8Array(1) }); } });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  let idle = false;
  f.q.onIdle().then(() => (idle = true));
  f.attempts[0].resolve({ status: 200, statusText: '' });
  await settle();
  const before = idle;
  f.attempts[1].resolve({ status: 200, statusText: '' });
  await settle();
  return { idleBeforeB: before, idleAfterB: idle, started: f.attempts.length };
});

await run('V-16 解決が決まった後の add', async () => {
  const f = fake({ endpoint: E });
  const p = f.q.onIdle();
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  return { state: await Promise.race([p.then(() => 'resolved'), settle().then(() => 'pending')]) };
});

await run('N-07/F-41 最後の項目の取消・add なしの onIdle', async () => {
  const f = fake({ endpoint: E });
  const fresh = await Promise.race([f.q.onIdle().then(() => 'resolved'), Promise.resolve().then(() => Promise.resolve()).then(() => 'pending')]);
  const id = f.q.add({ name: 'a', data: new Uint8Array(1) });
  const p = f.q.onIdle();
  f.q.cancel(id);
  return { fresh, afterCancel: await Promise.race([p.then(() => 'resolved'), settle().then(() => 'pending')]), aborted: f.attempts[0].aborted, ev: f.ev };
});

await run('C-08 progress リスナーで自分を cancel', async () => {
  const f = fake({ endpoint: E });
  f.q.on('progress', (e) => { if (e.sent === 1) f.q.cancel(e.id); });
  f.q.add({ name: 'a', data: new Uint8Array(3) });
  await settle();
  f.attempts[0].req.onProgress(1);
  f.attempts[0].req.onProgress(2);
  await settle();
  return f.ev;
});

await run('V-01/V-02 resume で満了済みを add の順、pause+resume 同期', async () => {
  const f = fake({ endpoint: E, concurrency: 3, retries: 1 });
  f.q.add({ name: 'a', data: new Uint8Array(1) });
  f.q.add({ name: 'b', data: new Uint8Array(1) });
  f.attempts[1].resolve({ status: 503, statusText: '' });
  await settle();
  f.attempts[0].resolve({ status: 503, statusText: '' });
  await settle();
  f.q.pause();
  f.fire(); f.fire(); // b, a の順に満了
  f.q.resume();
  const order = f.attempts.slice(2).map((x) => x.name);
  f.q.pause(); f.q.add({ name: 'c', data: new Uint8Array(1) }); f.q.resume();
  return { resendOrder: order, cStarted: f.attempts.some((x) => x.name === 'c') };
});

console.log(JSON.stringify(R, null, 1));
