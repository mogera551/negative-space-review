// 分岐台帳 G(progress)・H(cancel)・I(pause / resume)・J(onIdle)・K(on と発火)・L(内部の参照ほか)の行ごとのテスト。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { UnreachableError } from '../src/assert.ts';
import { createUploadQueue } from '../src/index.ts';
import { createHttpTransport } from '../src/transport.ts';
import { BASE, bytes, makeHarness, must, settle, track } from './helpers/fake.ts';
import { makeRealQueue, sleep } from './helpers/real.ts';
import { TestServer } from './helpers/server.ts';
import { checkNoAssertion, checkProgressRange } from './helpers/unreachable.ts';

let server: TestServer;
before(async () => {
  server = await TestServer.start();
});
after(async () => {
  await server.close();
});

const progressOf = (h: ReturnType<typeof makeHarness>, id: string): number[] =>
  h.eventsFor(id).flatMap((e) => (e.type === 'progress' ? [e.sent] : []));

// ---- G. progress ----

test('B-49: 試行の最初に sent = 0、送り出しが進むたびに progress を出す', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(10) });
  const attempt = h.transport.pendingFor('a');
  attempt.progress(4);
  attempt.progress(10);
  attempt.respond(200);
  await settle();
  assert.deepEqual(progressOf(h, id), [0, 4, 10]);

  const real = makeRealQueue({ endpoint: server.endpoint }, { chunkSize: 1000 });
  const id2 = real.queue.add({ name: 'b49', data: bytes(2500) });
  await real.queue.onIdle();
  assert.deepEqual(
    real.eventsFor(id2).flatMap((e) => (e.type === 'progress' ? [e.sent] : [])),
    [0, 1000, 2000, 2500],
  );
});

test('B-50: total は data.byteLength', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(7) });
  await settle();
  assert.deepEqual(h.eventsFor(id), [{ type: 'progress', id, sent: 0, total: 7 }]);
});

test('B-51: 到達不能 — sent が total を超えれば assert が働く。乱数の操作列では 0〜total に収まる', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(3) });
  const attempt = h.transport.pendingFor('a');
  assert.throws(() => attempt.request.onProgress(4), UnreachableError);
  assert.throws(() => attempt.request.onProgress(-1), UnreachableError);
  await checkProgressRange();
});

test('B-52: 0 バイトなら {sent: 0, total: 0} を 1 回だけ出す', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: new Uint8Array(0) });
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.deepEqual(h.eventsFor(id), [
    { type: 'progress', id, sent: 0, total: 0 },
    { type: 'done', id },
  ]);
});

test('B-53: 試行の中では進んだときだけ出し、送り直しでは 0 から数え直す', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(10) });
  const first = h.transport.pendingFor('a');
  first.progress(6);
  first.progress(6);
  first.progress(3);
  first.fail();
  await settle();
  h.timers.fireAll();
  h.transport.pendingFor('a').progress(2);
  await settle();
  assert.deepEqual(progressOf(h, id), [0, 6, 0, 2]);
});

test('B-54: 到達不能 — 終わった試行の進みには assert が働く', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(3) });
  const attempt = h.transport.pendingFor('a');
  attempt.respond(200);
  await settle();
  assert.throws(() => attempt.request.onProgress(1), UnreachableError);
});

test('B-54b: 取り消した後に届いた進みは捨てる', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(3) });
  const attempt = h.transport.pendingFor('a');
  await settle();
  h.queue.cancel(id);
  attempt.request.onProgress(2);
  await settle();
  assert.deepEqual(progressOf(h, id), [0]);
});

// ---- H. cancel ----

test('B-55: cancel の id が string でなければ TypeError', () => {
  const h = makeHarness();
  for (const bad of [undefined, null, 1, {}]) {
    assert.throws(() => h.queue.cancel(bad as never), TypeError);
  }
});

test('B-56: 知らない id の cancel は何もしない', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.cancel('nope');
  await settle();
  assert.equal(h.transport.pending().length, 1);
  const other = makeHarness();
  const foreign = other.queue.add({ name: 'b', data: bytes(1) });
  h.queue.cancel(foreign);
  assert.equal(other.transport.pending().length, 1);
});

test('B-57: 待ちの項目を取り消すと送らない', async () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  const id = h.queue.add({ name: 'b', data: bytes(1) });
  h.queue.cancel(id);
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.equal(h.transport.countFor('b'), 0);
});

test('B-58: 送信中を取り消すと中断し、送信中に数えない', async () => {
  const real = makeRealQueue({ endpoint: server.endpoint, concurrency: 1 });
  server.onRequest = (request) => {
    request.req.resume();
  };
  const id = real.queue.add({ name: 'b58', data: bytes(10) });
  await server.waitFor(() => server.arrivals('/up/b58') === 1);
  const request = must(server.requests.find((r) => r.url === '/up/b58'));
  real.queue.cancel(id);
  await server.waitFor(() => request.closed);
  assert.ok(request.closedEarly);
  await real.queue.onIdle();
  assert.ok(real.eventsFor(id).every((e) => e.type === 'progress'));
});

test('B-59: 再送待ち(待ち時間中・一時停止中に満了)を取り消すと送り直さない', async () => {
  const h = makeHarness();
  const waiting = h.queue.add({ name: 'a', data: bytes(1) });
  const due = h.queue.add({ name: 'b', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  h.transport.pendingFor('b').fail();
  await settle();
  h.queue.pause();
  must(h.timers.entries[1]).callback();
  must(h.timers.entries[1]).fired = true;
  h.queue.cancel(waiting);
  h.queue.cancel(due);
  h.queue.resume();
  await settle();
  assert.equal(h.transport.attempts.length, 2);
  assert.ok(must(h.timers.entries[0]).cleared);
});

test('B-57b: 到達不能 — 待ちの項目は待ちの並びにある(乱数の操作列で assert が働かない)', async () => {
  await checkNoAssertion();
});

test('B-60b: 到達不能 — 終わった項目は表に残らない(乱数の操作列で assert が働かない)', async () => {
  await checkNoAssertion();
});

test('B-60: 完了・失敗した項目の cancel は何もしない', async () => {
  const h = makeHarness({ retries: 0 });
  const ok = h.queue.add({ name: 'a', data: bytes(1) });
  const ng = h.queue.add({ name: 'b', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  h.transport.pendingFor('b').respond(404);
  await settle();
  const before = h.events.length;
  assert.doesNotThrow(() => {
    h.queue.cancel(ok);
    h.queue.cancel(ng);
  });
  await settle();
  assert.equal(h.events.length, before);
});

test('B-61: 二度目の cancel は何もしない', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.cancel(id);
  assert.doesNotThrow(() => h.queue.cancel(id));
  await settle();
  assert.equal(h.transport.attempts.length, 1);
});

test('B-62: 取り消してもイベントを出さない', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await settle();
  const count = h.events.length;
  h.queue.cancel(id);
  await settle();
  assert.equal(h.events.length, count);
});

test('B-63: 送信中を取り消して枠が空いたら次を始める', () => {
  const h = makeHarness({ concurrency: 1 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.add({ name: 'b', data: bytes(1) });
  h.queue.cancel(id);
  assert.equal(h.transport.pendingFor('b').name, 'b');
});

test('B-64: 取消で空になったら保留中の onIdle を解決する', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  const idle = track(h.queue.onIdle());
  await settle();
  assert.ok(!idle.resolved);
  h.queue.cancel(id);
  await settle();
  assert.ok(idle.resolved);
});

// ---- I. pause / resume ----

test('B-65: pause を 2 回呼んでも resume 1 回で再開する', () => {
  const h = makeHarness();
  h.queue.pause();
  h.queue.pause();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.resume();
  assert.equal(h.transport.attempts.length, 1);
});

test('B-66: pause は送信中を止めず、その結果も通常どおり扱う', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  const attempt = h.transport.pendingFor('a');
  h.queue.pause();
  assert.ok(!attempt.aborted);
  attempt.respond(200);
  await settle();
  assert.equal(h.eventsFor(id).at(-1)?.type, 'done');
});

test('B-67: 実行中の resume は何も変えない', async () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.add({ name: 'b', data: bytes(1) });
  h.queue.resume();
  await settle();
  assert.equal(h.transport.attempts.length, 1);
});

test('B-68: 待ちがないときの resume は始めるものがない', async () => {
  const h = makeHarness();
  h.queue.pause();
  h.queue.resume();
  await settle();
  assert.equal(h.transport.attempts.length, 0);
  assert.ok(track(h.queue.onIdle()));
});

test('B-69: 枠が埋まったまま resume しても、枠が空くまで待つ', async () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.pause();
  h.queue.add({ name: 'b', data: bytes(1) });
  h.queue.resume();
  assert.equal(h.transport.attempts.length, 1);
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.equal(h.transport.pendingFor('b').name, 'b');
});

test('B-70: 一時停止中に満了した送り直しは resume で始める', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  h.queue.pause();
  h.timers.fireAll();
  assert.equal(h.transport.pending().length, 0);
  h.queue.resume();
  assert.equal(h.transport.pendingFor('a').name, 'a');
});

test('B-70b: 一時停止中に満了した送り直しが複数あれば add の順に始める', async () => {
  const h = makeHarness({ concurrency: 3 });
  for (const name of ['c', 'a', 'b']) {
    h.queue.add({ name, data: bytes(1) });
  }
  for (const name of ['b', 'a', 'c']) {
    h.transport.pendingFor(name).fail();
  }
  await settle();
  h.queue.pause();
  for (const entry of [...h.timers.pending()].reverse()) {
    h.timers.fire(entry);
  }
  const before = h.transport.attempts.length;
  h.queue.resume();
  assert.deepEqual(h.transport.attempts.slice(before).map((a) => a.name), ['c', 'a', 'b']);
});

test('B-71: resume の呼び出しの中ではリスナーを呼ばない', () => {
  const h = makeHarness();
  h.queue.pause();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.resume();
  assert.equal(h.events.length, 0);
});

// ---- J. onIdle ----

test('B-72: 待ちがあれば onIdle は解決しない(一時停止中)', async () => {
  const h = makeHarness();
  h.queue.pause();
  h.queue.add({ name: 'a', data: bytes(1) });
  const idle = track(h.queue.onIdle());
  await settle();
  assert.ok(!idle.resolved);
});

test('B-73: 送信中があれば onIdle は解決しない', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  const idle = track(h.queue.onIdle());
  await settle();
  assert.ok(!idle.resolved);
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.ok(idle.resolved);
});

test('B-74: 再送待ちがあれば onIdle は解決しない', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  const idle = track(h.queue.onIdle());
  await settle();
  assert.equal(h.transport.pending().length, 0);
  assert.ok(!idle.resolved);
});

test('B-75: 呼んだ時点で既に空ならすぐ解決する', async () => {
  const h = makeHarness();
  const idle = track(h.queue.onIdle());
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(idle.resolved);
});

test('B-76: 空になったら保留中の onIdle をすべて解決する', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  const calls = [track(h.queue.onIdle()), track(h.queue.onIdle()), track(h.queue.onIdle())];
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.ok(calls.every((c) => c.resolved));
});

test('B-77: 失敗や取消があっても onIdle は解決し、reject しない', async () => {
  const h = makeHarness({ retries: 0 });
  h.queue.add({ name: 'a', data: bytes(1) });
  const b = h.queue.add({ name: 'b', data: bytes(1) });
  const idle = track(h.queue.onIdle());
  h.transport.pendingFor('a').respond(500);
  h.queue.cancel(b);
  await settle();
  assert.ok(idle.resolved && !idle.rejected);
});

test('B-78: onIdle に時間の上限はない(一時停止中は resume まで保留し、その後解決する)', async () => {
  const real = makeRealQueue({ endpoint: server.endpoint });
  server.onRequest = (request) => {
    request.respondAfterBody(200);
  };
  real.queue.pause();
  real.queue.add({ name: 'b78', data: bytes(1) });
  const idle = track(real.queue.onIdle());
  await sleep(200);
  assert.ok(!idle.resolved && !idle.rejected);
  real.queue.resume();
  await real.queue.onIdle();
  await settle();
  assert.ok(idle.resolved);
});

test('B-79: done のリスナーの中で add すると、onIdle はその項目が終わるまで解決しない', async () => {
  const h = makeHarness();
  let added = false;
  h.queue.on('done', () => {
    if (!added) {
      added = true;
      h.queue.add({ name: 'second', data: bytes(1) });
    }
  });
  h.queue.add({ name: 'first', data: bytes(1) });
  const idle = track(h.queue.onIdle());
  h.transport.pendingFor('first').respond(200);
  await settle();
  assert.ok(!idle.resolved);
  h.transport.pendingFor('second').respond(200);
  await settle();
  assert.ok(idle.resolved);
});

test('B-80: 一時停止中でも空になれば onIdle は解決する', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.pause();
  const idle = track(h.queue.onIdle());
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.ok(idle.resolved);
});

// ---- K. on と発火 ----

test('B-81: 知らないイベント名は TypeError', () => {
  const h = makeHarness();
  for (const bad of ['error', 'Done', '', 1, undefined]) {
    assert.throws(() => h.queue.on(bad as never, () => {}), TypeError);
  }
});

test('B-82: 関数でない listener は TypeError', () => {
  const h = makeHarness();
  for (const bad of [undefined, null, 1, 'f', {}]) {
    assert.throws(() => h.queue.on('done', bad as never), TypeError);
  }
});

test('B-83: 同じ関数を 2 回登録すると 2 回呼ぶ', async () => {
  const h = makeHarness();
  let calls = 0;
  const listener = (): void => {
    calls += 1;
  };
  h.queue.on('done', listener);
  h.queue.on('done', listener);
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.equal(calls, 2);
});

test('B-84: リスナーがなくても failed で例外にならない', async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on('unhandledRejection', onUnhandled);
  const queue = createUploadQueue({ endpoint: 'http://127.0.0.1:1/up', retries: 0 });
  queue.add({ name: 'a', data: bytes(1) });
  await queue.onIdle();
  process.off('unhandledRejection', onUnhandled);
  assert.deepEqual(unhandled, []);
});

test('B-85: リスナーが投げても残りのリスナーを呼び、待ち行列は進み、例外は後で投げ直す', async () => {
  const h = makeHarness();
  const boom = new Error('listener boom');
  const seen: string[] = [];
  h.queue.on('done', () => {
    throw boom;
  });
  h.queue.on('done', (e) => seen.push(e.id));
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.add({ name: 'b', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  h.transport.pendingFor('b').respond(200);
  await h.queue.onIdle();
  assert.equal(seen.length, 2);
  assert.deepEqual(h.listenerErrors, [boom, boom]);

  // 既定では queueMicrotask で投げ直すので、プロセスの uncaughtException になる
  const fixture = fileURLToPath(new URL('./fixtures/throwing-listener.ts', import.meta.url));
  const child = spawnSync(process.execPath, [fixture], { encoding: 'utf8', timeout: 20_000 });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /listener boom from fixture/);
  assert.match(child.stdout, /second listener called/);
});

test('B-86: リスナーが返した Promise は見ない(reject されても待ち行列は進む)', async () => {
  const h = makeHarness();
  const returned: Array<Promise<void>> = [];
  h.queue.on('progress', () => {
    const p = Promise.reject(new Error('async listener'));
    p.catch(() => {});
    returned.push(p);
    return p;
  });
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  await h.queue.onIdle();
  assert.ok(returned.length > 0);
  assert.deepEqual(h.listenerErrors, []);
});

test('B-87: リスナーの中から公開メソッドを呼べ、その場で効く', async () => {
  const h = makeHarness({ concurrency: 1 });
  const extra: string[] = [];
  let step = 0;
  h.queue.on('progress', (e) => {
    step += 1;
    if (step === 1) {
      const id = h.queue.add({ name: 'b', data: bytes(1) });
      h.queue.cancel(id);
      h.queue.pause();
      h.queue.resume();
      h.queue.on('done', (d) => extra.push(d.id));
      void h.queue.onIdle();
      assert.equal(h.transport.attempts.length, 1);
      void e;
    }
  });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await settle();
  h.transport.pendingFor('a').respond(200);
  await h.queue.onIdle();
  assert.deepEqual(extra, [id]);
  assert.equal(h.transport.countFor('b'), 0);
});

// ---- L. 内部の参照ほか ----

test('B-88: 取り消して表から消した項目に、遅れて届いた進みと結果は捨てる', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(2) });
  const attempt = h.transport.pendingFor('a');
  h.queue.cancel(id);
  attempt.request.onProgress(1);
  await settle();
  assert.equal(h.transport.pending().length, 0);
  assert.deepEqual(h.eventsFor(id), []);
});

test('B-88b: 到達不能 — 再送待ちでない項目に満了が届けば assert が働く', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  const entry = must(h.timers.entries[0]);
  h.queue.cancel(id);
  assert.throws(() => entry.callback(), UnreachableError);
});

test('B-89: id は UUID で、重ならない', () => {
  const queue = createUploadQueue({ endpoint: BASE });
  queue.pause();
  const ids = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const id = queue.add({ name: `f${String(i)}`, data: new Uint8Array(0) });
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 1000);
});

test('B-90: 待ち行列はそれぞれ自分の concurrency まで送る', () => {
  const a = makeHarness({ concurrency: 1 });
  const b = makeHarness({ concurrency: 2 });
  for (let i = 0; i < 3; i++) {
    a.queue.add({ name: `f${String(i)}`, data: bytes(1) });
    b.queue.add({ name: `f${String(i)}`, data: bytes(1) });
  }
  assert.equal(a.transport.pending().length, 1);
  assert.equal(b.transport.pending().length, 2);
});

test('B-91: 未配信のイベントがある間は空にしない(done のリスナーが onIdle より先に呼ばれる)', async () => {
  const h = makeHarness();
  const order: string[] = [];
  h.queue.on('done', () => order.push('done'));
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  await Promise.resolve();
  await Promise.resolve();
  const idle = h.queue.onIdle().then(() => order.push('idle'));
  await idle;
  assert.deepEqual(order, ['done', 'idle']);
});

test('B-92: 取消の前に積まれた未配信のイベントは出さない', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.cancel(id);
  await settle();
  assert.deepEqual(h.eventsFor(id), []);
});

test('B-93: 配っている最中に足したリスナーは、そのイベントには呼ばれず、次から呼ばれる', async () => {
  const h = makeHarness();
  const late: number[] = [];
  let registered = false;
  h.queue.on('progress', () => {
    if (!registered) {
      registered = true;
      h.queue.on('progress', (e) => late.push(e.sent));
    }
  });
  h.queue.add({ name: 'a', data: bytes(4) });
  await settle();
  assert.deepEqual(late, []);
  h.transport.pendingFor('a').progress(4);
  await settle();
  assert.deepEqual(late, [4]);
});

test('B-94: 成功したとき sent = total を出していなければ、done の前に出す', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(5) });
  const attempt = h.transport.pendingFor('a');
  attempt.progress(2);
  attempt.respond(200);
  await settle();
  assert.deepEqual(h.eventsFor(id).map((e) => (e.type === 'progress' ? e.sent : e.type)), [0, 2, 5, 'done']);
  const h2 = makeHarness();
  const id2 = h2.queue.add({ name: 'a', data: bytes(5) });
  h2.transport.pendingFor('a').progress(5);
  h2.transport.pendingFor('a').respond(200);
  await settle();
  assert.deepEqual(h2.eventsFor(id2).map((e) => (e.type === 'progress' ? e.sent : e.type)), [0, 5, 'done']);
});

test('B-95: 決着の後に届いた書き込みの完了は進みとして知らせない', async () => {
  // 本文の最初の塊を受けたらヘッダーだけ先に返し、本文は最後まで読む。クライアントは本文を書き終える前に決着する
  server.onRequest = (request) => {
    request.req.once('data', () => {
      request.res.writeHead(200, { 'content-length': '2' });
      request.res.flushHeaders();
    });
    request.req.on('end', () => {
      request.res.end('ok');
      request.responded = true;
    });
  };
  const real = makeRealQueue({ endpoint: server.endpoint }, { chunkSize: 16 * 1024 });
  const size = 4 * 1024 * 1024;
  const id = real.queue.add({ name: 'b95', data: new Uint8Array(size) });
  await real.queue.onIdle();
  await server.waitFor(() => server.requests.some((r) => r.url === '/up/b95' && r.bodyComplete));
  await sleep(50);
  const events = real.eventsFor(id);
  const done = events.findIndex((e) => e.type === 'done');
  assert.equal(done, events.length - 1, 'done の後にイベントがある');
  const lastProgress = events[done - 1];
  assert.ok(lastProgress?.type === 'progress' && lastProgress.sent === size);
  // 途中で決着している(塊の数だけ progress が出ていない)ことで、決着の後の書き込みを通ったとわかる
  assert.ok(events.filter((e) => e.type === 'progress').length < size / (16 * 1024));
});

test('B-95b: 決着の後、本文が来ないまま止まる接続は idleTimeout で切る', async () => {
  let response: { closed: boolean } | undefined;
  server.onRequest = (request) => {
    response = request;
    request.req.on('end', () => {
      request.res.writeHead(200, { 'content-length': '1000' });
      request.res.write('x');
      request.responded = true;
    });
    request.req.resume();
  };
  const real = makeRealQueue({ endpoint: server.endpoint }, { idleTimeoutMs: 100 });
  const id = real.queue.add({ name: 'b95b', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(real.eventsFor(id).at(-1)?.type, 'done');
  await server.waitFor(() => response?.closed === true, 2000);
});

test('B-97: 到達不能 — 送り手の設定が正でなければ assert が働く', () => {
  assert.throws(() => createHttpTransport({ idleTimeoutMs: 0, chunkSize: 1 }), UnreachableError);
  assert.throws(() => createHttpTransport({ idleTimeoutMs: 1, chunkSize: 0 }), UnreachableError);
});

test('B-96: 到達不能 — 中断済みの signal で試行を始めれば assert が働く', async () => {
  const transport = createHttpTransport({ idleTimeoutMs: 1000, chunkSize: 1024 });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    transport({
      url: new URL(`${server.endpoint}/b96`),
      body: bytes(1),
      headers: {},
      signal: controller.signal,
      onProgress: () => {},
    }),
    UnreachableError,
  );
});
