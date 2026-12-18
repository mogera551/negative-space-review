// 分岐台帳 C(始めるかの判定)・D(1 回の試行)・E(失敗と送り直し)・F(成功)の行ごとのテスト。
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import fc from 'fast-check';
import { UnreachableError } from '../src/assert.ts';
import { classifyStatus } from '../src/classify.ts';
import { HttpStatusError, TimeoutError } from '../src/errors.ts';
import { RETRY_CAP_MS, retryDelayMs } from '../src/queue.ts';
import { createHttpTransport, type Transport, type TransportResponse } from '../src/transport.ts';
import { bytes, makeHarness, must, sameBytes, settle } from './helpers/fake.ts';
import { makeRealQueue, sleep } from './helpers/real.ts';
import { TestServer } from './helpers/server.ts';
import { checkAttemptBounds, checkNoAssertion, checkNoOverflow, runRandom } from './helpers/unreachable.ts';

let server: TestServer;
before(async () => {
  server = await TestServer.start();
});
after(async () => {
  await server.close();
});

const url = new URL('http://fake.test/up/a');

async function failAndRetry(h: ReturnType<typeof makeHarness>, name: string, act: (attempt: ReturnType<typeof h.transport.pendingFor>) => void): Promise<void> {
  act(h.transport.pendingFor(name));
  await settle();
  h.timers.fireAll();
  await settle();
}

// ---- C. 始めるかの判定 ----

test('B-24: 一時停止中は始めず、待ちはそのまま残る', async () => {
  const h = makeHarness();
  h.queue.pause();
  h.queue.add({ name: 'a', data: bytes(1) });
  await settle();
  assert.equal(h.transport.attempts.length, 0);
  h.queue.resume();
  assert.equal(h.transport.attempts.length, 1);
});

test('B-25: 待ちが空、または同じ name の先行で全部止まっていれば始めない', async () => {
  const h = makeHarness({ concurrency: 3 });
  h.queue.resume();
  assert.equal(h.transport.attempts.length, 0);
  h.queue.add({ name: 'x', data: bytes(1) });
  h.queue.add({ name: 'x', data: bytes(1) });
  h.queue.add({ name: 'x', data: bytes(1) });
  assert.equal(h.transport.attempts.length, 1);
});

test('B-26: 枠がなければ始めない', () => {
  const h = makeHarness({ concurrency: 2 });
  for (const name of ['a', 'b', 'c']) {
    h.queue.add({ name, data: bytes(1) });
  }
  assert.deepEqual(h.transport.pending().map((a) => a.name), ['a', 'b']);
});

test('B-26b: 到達不能 — 枠を持つ項目は concurrency を超えない(乱数の操作列)', async () => {
  await checkNoOverflow();
});

test('B-27: 到達不能 — 待ちから undefined を取り出さない(乱数の操作列で assert が働かない)', async () => {
  await checkNoAssertion();
});

test('B-28: 枠が空いていれば同じ呼び出しの中で始める', async () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  assert.equal(h.transport.attempts.length, 1);
  h.queue.add({ name: 'b', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  await settle();
  assert.equal(h.transport.pendingFor('b').name, 'b');
});

test('B-29: add の順に始める', async () => {
  const h = makeHarness({ concurrency: 1 });
  for (const name of ['c', 'a', 'b']) {
    h.queue.add({ name, data: bytes(1) });
  }
  const order: string[] = [];
  for (let i = 0; i < 3; i++) {
    const attempt = must(h.transport.pending()[0]);
    order.push(attempt.name);
    attempt.respond(200);
    await settle();
  }
  assert.deepEqual(order, ['c', 'a', 'b']);
});

test('B-30: 再送待ちは枠を持つので、待ちの項目より先に送り直す', async () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.add({ name: 'b', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  assert.equal(h.transport.pending().length, 0);
  h.timers.fireAll();
  assert.deepEqual(h.transport.pending().map((a) => a.name), ['a']);
});

// ---- D. 1 回の試行 ----

test('B-03b: 到達不能 — http: と https: 以外の URL を送り手に渡せば assert が働く', async () => {
  const transport = createHttpTransport({ idleTimeoutMs: 1000, chunkSize: 1024 });
  await assert.rejects(
    transport({ url: new URL('ftp://x.test/a'), body: bytes(1), headers: {}, signal: new AbortController().signal, onProgress: () => {} }),
    UnreachableError,
  );
});

const segmentArb = fc
  .string({ unit: 'grapheme', minLength: 1, maxLength: 8 })
  .filter((s) => !s.includes('/') && s !== '.' && s !== '..');

test('B-31: 到達不能 — 検査を通った name で URL の組み立てが失敗しない', () => {
  fc.assert(
    fc.property(fc.array(segmentArb, { minLength: 1, maxLength: 3 }), (segments) => {
      const h = makeHarness();
      const name = segments.join('/');
      h.queue.add({ name, data: bytes(1) });
      assert.equal(must(h.transport.attempts[0]).name, name);
    }),
  );
});

test('B-32: 通信の失敗(接続を切られる・接続を拒まれる)は送り直す', async () => {
  let n = 0;
  server.onRequest = (request) => {
    n += 1;
    if (n === 1) {
      request.destroy();
    } else {
      request.respondAfterBody(200);
    }
  };
  const real = makeRealQueue({ endpoint: server.endpoint, retries: 1 });
  const id = real.queue.add({ name: 'b32', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(server.arrivals('/up/b32'), 2);
  assert.equal(real.eventsFor(id).at(-1)?.type, 'done');

  const refused = makeRealQueue({ endpoint: 'http://127.0.0.1:1/up', retries: 1 });
  const id2 = refused.queue.add({ name: 'x', data: bytes(1) });
  await refused.queue.onIdle();
  const failed = refused.eventsFor(id2).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error instanceof Error);
  assert.equal(refused.eventsFor(id2).filter((e) => e.type === 'progress' && e.sent === 0).length, 2);
});

test('B-32b: 取消による中断は失敗として扱わない(failed を出さず、送り直さない)', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  const attempt = h.transport.pendingFor('a');
  h.queue.cancel(id);
  await settle();
  assert.ok(attempt.aborted);
  assert.equal(h.timers.entries.length, 0);
  assert.ok(!h.eventsFor(id).some((e) => e.type === 'failed'));
});

test('B-32c: 時間切れは送り直す', async () => {
  const h = makeHarness({ retries: 1 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await failAndRetry(h, 'a', (a) => a.fail(new TimeoutError('t')));
  assert.equal(h.transport.countFor('a'), 2);
  h.transport.pendingFor('a').fail(new TimeoutError('t2'));
  await settle();
  const failed = h.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error.name === 'TimeoutError');
});

test('B-32d: 送り手が同期で例外を投げたら通信の失敗として扱う', async () => {
  const boom = new Error('sync boom');
  const throwing: Transport = () => {
    throw boom;
  };
  const h = makeHarness({ retries: 1 }, { transport: throwing });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await settle();
  assert.equal(h.timers.pending().length, 1);
  h.timers.fireAll();
  await settle();
  const failed = h.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error === boom);
});

test('B-32e: Error でない値で失敗したら Error に包み、元の値を cause に入れる', async () => {
  const rejecting: Transport = () => Promise.reject(new Error('x').message);
  const h = makeHarness({ retries: 0 }, { transport: rejecting });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await settle();
  const failed = h.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error instanceof Error);
  assert.equal(failed.error.cause, 'x');
});

async function outcomeOf(status: number, retries = 1): Promise<{ attempts: number; types: string[]; error?: Error }> {
  const h = makeHarness({ retries });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').respond(status, 'X');
  await settle();
  h.timers.fireAll();
  await settle();
  const failed = h.eventsFor(id).find((e) => e.type === 'failed');
  return {
    attempts: h.transport.attempts.length,
    types: h.eventsFor(id).map((e) => e.type),
    ...(failed?.type === 'failed' ? { error: failed.error } : {}),
  };
}

test('B-33: 2xx は成功、3xx はリダイレクトを追わず送り直さない失敗', async () => {
  for (const status of [200, 201, 204, 299]) {
    const r = await outcomeOf(status);
    assert.equal(r.attempts, 1);
    assert.equal(r.types.at(-1), 'done', String(status));
  }
  for (const status of [300, 301, 302, 307, 308]) {
    const r = await outcomeOf(status);
    assert.equal(r.attempts, 1, String(status));
    assert.equal(r.types.at(-1), 'failed');
    assert.ok(r.error instanceof HttpStatusError);
  }
});

test('B-33b: 408・425・429 は送り直し、それ以外の 4xx は送り直さない', async () => {
  for (const status of [408, 425, 429]) {
    assert.equal((await outcomeOf(status)).attempts, 2, String(status));
  }
  for (const status of [400, 401, 403, 404, 409, 413, 499]) {
    const r = await outcomeOf(status);
    assert.equal(r.attempts, 1, String(status));
    assert.equal(r.types.at(-1), 'failed');
  }
});

test('B-33c: 5xx は送り直す', async () => {
  for (const status of [500, 502, 503, 599]) {
    assert.equal((await outcomeOf(status)).attempts, 2, String(status));
  }
});

test('B-33d: 到達不能 — 1xx は最終の応答にならない(assert が働く。103 の後の 200 は成功)', async () => {
  for (const status of [100, 101, 103, 199]) {
    assert.throws(() => classifyStatus(status, '', url), UnreachableError);
  }
  server.onRequest = (request) => {
    request.res.writeEarlyHints({ link: '</a.css>; rel=preload' });
    request.respondAfterBody(200);
  };
  const real = makeRealQueue({ endpoint: server.endpoint, retries: 0 });
  const id = real.queue.add({ name: 'b33d', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(real.eventsFor(id).at(-1)?.type, 'done');
});

test('B-33e: 600〜999 は送り直さない失敗', async () => {
  for (const status of [600, 700, 999]) {
    const r = await outcomeOf(status);
    assert.equal(r.attempts, 1, String(status));
    assert.equal(r.types.at(-1), 'failed');
  }
});

test('B-33f: 到達不能 — 3 桁の整数でない状態コードには assert が働く', () => {
  for (const status of [0, 99, 1000, 1.5, Number.NaN]) {
    assert.throws(() => classifyStatus(status, '', url), UnreachableError, String(status));
  }
});

test('B-34: 状態行を受け取った後に本文の読み取りで切れても、状態コードで成否を決める', async () => {
  server.onRequest = (request) => {
    request.req.on('end', () => {
      request.res.writeHead(200, { 'content-length': '100' });
      request.res.write('0123456789');
      setTimeout(() => request.req.socket.destroy(), 20);
    });
    request.req.resume();
  };
  const real = makeRealQueue({ endpoint: server.endpoint, retries: 0 });
  const id = real.queue.add({ name: 'b34', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(real.eventsFor(id).at(-1)?.type, 'done');
  await sleep(50);
});

test('B-35: 応答が来ないまま idleTimeout が過ぎたら時間切れとして送り直す', async () => {
  server.onRequest = (request) => {
    request.req.resume();
  };
  const real = makeRealQueue({ endpoint: server.endpoint, retries: 1 }, { idleTimeoutMs: 80 });
  const id = real.queue.add({ name: 'b35', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(server.arrivals('/up/b35'), 2);
  const failed = real.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error instanceof TimeoutError);
});

test('B-36: 本文の送り出しが止まったら時間切れにする', async () => {
  server.onRequest = (request) => {
    request.req.pause();
  };
  const real = makeRealQueue({ endpoint: server.endpoint, retries: 0 }, { idleTimeoutMs: 150 });
  const id = real.queue.add({ name: 'b36', data: new Uint8Array(32 * 1024 * 1024) });
  const started = Date.now();
  await real.queue.onIdle();
  const failed = real.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed' && failed.error instanceof TimeoutError);
  assert.ok(Date.now() - started < 5000);
});

/** abort を無視して、テストが決めた時に結果を返す送り手。 */
function lateTransport(): { transport: Transport; settleLate: Array<(ok: boolean) => void> } {
  const settleLate: Array<(ok: boolean) => void> = [];
  const transport: Transport = () =>
    new Promise<TransportResponse>((resolve, reject) => {
      settleLate.push((ok) => {
        if (ok) {
          resolve({ status: 200, statusText: 'OK' });
        } else {
          reject(new Error('late failure'));
        }
      });
    });
  return { transport, settleLate };
}

test('B-37: 取り消した後に届いた成功の結果は捨てる', async () => {
  const late = lateTransport();
  const h = makeHarness({}, { transport: late.transport });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.cancel(id);
  must(late.settleLate[0])(true);
  await settle();
  assert.deepEqual(h.eventsFor(id), []);
});

test('B-38: 到達不能 — 1 項目の試行は同時に 1 つ(乱数の操作列)', async () => {
  await checkAttemptBounds();
});

test('B-38b: 取り消した後に届いた失敗の結果も捨て、送り直さない', async () => {
  const late = lateTransport();
  const h = makeHarness({}, { transport: late.transport });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.cancel(id);
  must(late.settleLate[0])(false);
  await settle();
  assert.deepEqual(h.eventsFor(id), []);
  assert.equal(h.timers.entries.length, 0);
});

test('B-39: PUT に Content-Type と Content-Length を付ける', async () => {
  server.onRequest = (request) => {
    request.respondAfterBody(200);
  };
  const real = makeRealQueue({ endpoint: server.endpoint });
  real.queue.add({ name: 'b39', data: bytes(123) });
  await real.queue.onIdle();
  const request = must(server.requests.find((r) => r.url === '/up/b39'));
  assert.equal(request.method, 'PUT');
  assert.equal(request.headers['content-type'], 'application/octet-stream');
  assert.equal(request.headers['content-length'], '123');
});

test('B-39b: ほかに付くのは HTTP の道具が足す Host と Connection だけ', async () => {
  const real = makeRealQueue({ endpoint: server.endpoint });
  real.queue.add({ name: 'b39b', data: bytes(3) });
  await real.queue.onIdle();
  const request = must(server.requests.find((r) => r.url === '/up/b39b'));
  assert.deepEqual([...request.rawHeaderNames].sort(), ['connection', 'content-length', 'content-type', 'host']);
});

// ---- E. 失敗と送り直し ----

test('B-40: 成功した項目は再び送らず、終わった項目として扱う', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').respond(200);
  await settle();
  h.queue.cancel(id);
  h.queue.pause();
  h.queue.resume();
  await settle();
  assert.equal(h.transport.attempts.length, 1);
  assert.deepEqual(h.eventsFor(id).map((e) => e.type), ['progress', 'progress', 'done']);
});

test('B-41: 送り直しが残っていれば送り直し、使い切ったらやめる', async () => {
  const h = makeHarness({ retries: 2 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await failAndRetry(h, 'a', (a) => a.fail());
  await failAndRetry(h, 'a', (a) => a.fail());
  assert.equal(h.transport.countFor('a'), 3);
  h.transport.pendingFor('a').fail();
  await settle();
  assert.equal(h.timers.pending().length, 0);
  assert.equal(h.transport.countFor('a'), 3);
  assert.equal(h.eventsFor(id).at(-1)?.type, 'failed');
});

test('B-41b: 到達不能 — 送信の回数は retries + 1 を超えない(乱数の操作列)', async () => {
  await runRandom((ctx) => {
    const names = ctx.added.map((a) => a.name);
    if (new Set(names).size === names.length) {
      for (const name of names) {
        assert.ok(ctx.h.transport.countFor(name) <= ctx.retries + 1);
      }
    }
  });
});

test('B-42: failed はやめたときに 1 回だけ出し、途中の失敗では出さない', async () => {
  const h = makeHarness({ retries: 2 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await failAndRetry(h, 'a', (a) => a.fail());
  assert.ok(!h.eventsFor(id).some((e) => e.type === 'failed'));
  await failAndRetry(h, 'a', (a) => a.respond(503));
  h.transport.pendingFor('a').fail();
  await settle();
  assert.equal(h.eventsFor(id).filter((e) => e.type === 'failed').length, 1);
});

test('B-43: failed の error は最後の試行の失敗', async () => {
  const h = makeHarness({ retries: 1 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  await failAndRetry(h, 'a', (a) => a.fail(new Error('first')));
  h.transport.pendingFor('a').respond(503, 'Service Unavailable');
  await settle();
  const failed = h.eventsFor(id).find((e) => e.type === 'failed');
  assert.ok(failed?.type === 'failed');
  assert.match(failed.error.message, /HTTP 503 Service Unavailable/);
  assert.deepEqual(failed.error.cause, { status: 503 });
});

test('B-44b: 到達不能 — 送り直しの回数が 1 未満なら assert が働く', () => {
  for (const bad of [0, -1, 1.5]) {
    assert.throws(() => retryDelayMs(bad), UnreachableError, String(bad));
  }
});

test('B-44: n 回目の送り直しの前に 250 ms × 2^(n−1) 待つ(上限 10 秒)', async () => {
  const h = makeHarness({ retries: 3 });
  h.queue.add({ name: 'a', data: bytes(1) });
  for (let i = 0; i < 3; i++) {
    await failAndRetry(h, 'a', (a) => a.fail());
  }
  assert.deepEqual(h.timers.entries.map((e) => e.ms), [250, 500, 1000]);
  assert.equal(retryDelayMs(6), 8000);
  assert.equal(retryDelayMs(7), RETRY_CAP_MS);
  assert.equal(retryDelayMs(1000), RETRY_CAP_MS);
});

test('B-45: 一時停止中に満了した送り直しは始めず、resume で送り直す', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  h.queue.pause();
  h.timers.fireAll();
  await settle();
  assert.equal(h.transport.countFor('a'), 1);
  h.queue.resume();
  assert.equal(h.transport.countFor('a'), 2);
});

test('B-46: 再送待ちを取り消すと送り直さない', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  const timer = must(h.timers.entries[0]);
  h.queue.cancel(id);
  assert.ok(timer.cleared);
  await settle();
  assert.equal(h.transport.countFor('a'), 1);
});

test('B-47: 送り直す本文は add の時点の内容', async () => {
  const h = makeHarness();
  const data = bytes(5, 3);
  const expected = new Uint8Array(data);
  h.queue.add({ name: 'a', data });
  data.fill(9);
  await failAndRetry(h, 'a', (a) => a.fail());
  assert.ok(sameBytes(h.transport.pendingFor('a').body, expected));
});

// ---- F. 成功 ----

test('B-48: 成功したら done を 1 回だけ出す', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(2) });
  h.transport.pendingFor('a').respond(204);
  await settle();
  await settle();
  assert.equal(h.eventsFor(id).filter((e) => e.type === 'done').length, 1);
});
