// SPEC.md 6.4 の性質(PQ。質問への回答で確定したもの)の性質テスト。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import fc from 'fast-check';
import { HttpStatusError, TimeoutError } from '../src/errors.ts';
import { createUploadQueue } from '../src/index.ts';
import { RETRY_CAP_MS } from '../src/queue.ts';
import type { UploadQueueOptions } from '../src/types.ts';
import { BASE, bytes, type Harness, makeHarness, must, sameBytes, settle, track } from './helpers/fake.ts';
import { makeRealQueue } from './helpers/real.ts';
import { configArb, opsArb, runScenario, type ScenarioContext } from './helpers/scenario.ts';
import { TestServer } from './helpers/server.ts';

let server: TestServer;
before(async () => {
  server = await TestServer.start();
});
after(async () => {
  await server.close();
});

const RUNS = 150;

/** 一時停止を解き、残りを全部成功させて空にする。 */
async function drain(h: Harness): Promise<void> {
  h.queue.resume();
  for (let i = 0; i < 200; i++) {
    h.timers.fireAll();
    h.transport.pending().forEach((a) => a.respond(200));
    await settle();
    if (h.transport.pending().length === 0 && h.timers.pending().length === 0) {
      return;
    }
  }
  throw new Error('drain did not finish');
}

async function randomRun(
  check: (ctx: ScenarioContext) => void | Promise<void>,
  options: { uniqueNames?: boolean; afterStep?: (ctx: ScenarioContext) => void } = {},
): Promise<void> {
  await fc.assert(
    fc.asyncProperty(configArb, opsArb(4, 50), async (config, ops) => {
      const ctx = await runScenario(
        { ...config, uniqueNames: options.uniqueNames ?? false, ...(options.afterStep === undefined ? {} : { afterStep: options.afterStep }) },
        ops,
      );
      await check(ctx);
    }),
    { numRuns: RUNS },
  );
}

test('PQ-01: 取り消さなかった項目には、onIdle の解決までに done か failed がちょうど 1 回出る', async () => {
  await randomRun(async (ctx) => {
    let resolvedAt = -1;
    const idle = ctx.h.queue.onIdle().then(() => {
      resolvedAt = ctx.h.events.length;
    });
    await drain(ctx.h);
    await idle;
    for (const added of ctx.added) {
      const terminal = ctx.h.eventsFor(added.id).filter((e) => e.type !== 'progress').length;
      assert.equal(terminal, ctx.cancelled.has(added.id) ? 0 : 1, added.name);
    }
    assert.equal(resolvedAt, ctx.h.events.length);
  });
});

test('PQ-02: done / failed / 取消の後、その id のイベントは出ない', async () => {
  await randomRun(async (ctx) => {
    await drain(ctx.h);
    for (const added of ctx.added) {
      const events = ctx.h.eventsFor(added.id);
      const terminal = events.findIndex((e) => e.type !== 'progress');
      if (terminal >= 0) {
        assert.equal(terminal, events.length - 1);
      }
      const cancelled = ctx.cancelled.get(added.id);
      if (cancelled !== undefined) {
        assert.equal(events.length, cancelled.events);
      }
    }
  });
});

test('PQ-03: 取り消した項目はその後送られず、送信中なら中断される。枠が空けば次が始まる', async () => {
  await randomRun(
    async (ctx) => {
      await drain(ctx.h);
      for (const [id, info] of ctx.cancelled) {
        const name = must(ctx.added.find((a) => a.id === id)).name;
        assert.equal(ctx.h.transport.countFor(name), info.attempts);
        if (info.pending !== undefined) {
          assert.ok(info.pending.aborted);
        }
      }
    },
    { uniqueNames: true },
  );
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), async (concurrency) => {
      const h = makeHarness({ concurrency });
      const ids = Array.from({ length: concurrency + 1 }, (_, i) => h.queue.add({ name: `f${String(i)}`, data: bytes(1) }));
      h.queue.cancel(must(ids[0]));
      assert.equal(h.transport.pendingFor(`f${String(concurrency)}`).name, `f${String(concurrency)}`);
    }),
  );
});

test('PQ-04: 取り消してもイベントは出ない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.constantFrom('queued', 'sending', 'retry'), async (where) => {
      const h = makeHarness({ concurrency: 1 });
      h.queue.add({ name: 'blocker', data: bytes(1) });
      const id = h.queue.add({ name: 'a', data: bytes(2) });
      if (where !== 'queued') {
        h.transport.pendingFor('blocker').respond(200);
        await settle();
      }
      if (where === 'retry') {
        h.transport.pendingFor('a').fail();
      }
      await settle();
      const before = h.eventsFor(id).length;
      h.queue.cancel(id);
      await drain(h);
      assert.equal(h.eventsFor(id).length, before);
    }),
  );
});

test('PQ-05: 知らない id・終わった項目・二度目の cancel は例外を投げず、何も変えない', async () => {
  await randomRun(async (ctx) => {
    const terminal = ctx.added.filter((a) => ctx.cancelled.has(a.id) || ctx.h.eventsFor(a.id).some((e) => e.type !== 'progress'));
    const snapshot = (): string =>
      JSON.stringify([ctx.h.transport.pending().map((a) => a.name), ctx.h.timers.pending().length, ctx.h.events.length]);
    const before = snapshot();
    for (const id of [...terminal.map((a) => a.id), 'unknown', '']) {
      ctx.h.queue.cancel(id);
    }
    await settle();
    assert.equal(snapshot(), before);
  });
});

test('PQ-06: progress は total = byteLength、0 ≤ sent ≤ total、試行の中で減らず、最初は 0、done の前に total', async () => {
  await randomRun(async (ctx) => {
    await drain(ctx.h);
    for (const added of ctx.added) {
      const events = ctx.h.eventsFor(added.id);
      let last = -1;
      for (const event of events) {
        if (event.type === 'progress') {
          assert.equal(event.total, added.data.byteLength);
          assert.ok(event.sent >= 0 && event.sent <= event.total);
          if (event.sent === 0) {
            last = 0;
          } else {
            assert.ok(event.sent > last, 'sent が試行の中で減った');
            last = event.sent;
          }
        }
      }
      if (events.length > 0) {
        assert.deepEqual(events[0], { type: 'progress', id: added.id, sent: 0, total: added.data.byteLength });
      }
      const doneIndex = events.findIndex((e) => e.type === 'done');
      if (doneIndex > 0) {
        assert.deepEqual(events[doneIndex - 1], { type: 'progress', id: added.id, sent: added.data.byteLength, total: added.data.byteLength });
      }
    }
  });
});

type Failure = { kind: 'net'; message: string } | { kind: 'status'; status: number } | { kind: 'timeout' };
const failureArb: fc.Arbitrary<Failure> = fc.oneof(
  fc.string().map((message): Failure => ({ kind: 'net', message })),
  fc.constantFrom(408, 425, 429, 500, 502, 503).map((status): Failure => ({ kind: 'status', status })),
  fc.constant<Failure>({ kind: 'timeout' }),
);

test('PQ-07: failed の error は最後の試行の失敗を表す', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(failureArb, { minLength: 1, maxLength: 4 }), async (failures) => {
      const h = makeHarness({ retries: failures.length - 1 });
      const id = h.queue.add({ name: 'a', data: bytes(1) });
      let lastError: Error | undefined;
      for (const failure of failures) {
        const attempt = h.transport.pendingFor('a');
        if (failure.kind === 'net') {
          lastError = new Error(failure.message);
          attempt.fail(lastError);
        } else if (failure.kind === 'timeout') {
          lastError = new TimeoutError('t');
          attempt.fail(lastError);
        } else {
          lastError = undefined;
          attempt.respond(failure.status, 'S');
        }
        await settle();
        h.timers.fireAll();
      }
      await settle();
      const failed = h.eventsFor(id).find((e) => e.type === 'failed');
      assert.ok(failed?.type === 'failed');
      const last = must(failures.at(-1));
      if (last.kind === 'status') {
        assert.ok(failed.error instanceof HttpStatusError);
        assert.match(failed.error.message, new RegExp(`HTTP ${String(last.status)}`));
      } else {
        assert.equal(failed.error, lastError);
      }
    }),
  );
});

test('PQ-08: 5xx・408・425・429 は送り直し、それ以外の 4xx・3xx・600 以上は送り直さない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 200, max: 999 }), fc.integer({ min: 0, max: 3 }), async (status, retries) => {
      const h = makeHarness({ retries });
      const id = h.queue.add({ name: 'a', data: bytes(1) });
      for (let i = 0; i <= retries; i++) {
        h.transport.pending().forEach((a) => a.respond(status, 'S'));
        await settle();
        h.timers.fireAll();
      }
      await settle();
      const retryable = status === 408 || status === 425 || status === 429 || (status >= 500 && status < 600);
      const success = status < 300;
      assert.equal(h.transport.attempts.length, retryable ? retries + 1 : 1);
      assert.equal(h.eventsFor(id).at(-1)?.type, success ? 'done' : 'failed');
    }),
    { numRuns: 300 },
  );
});

test('PQ-09: 送り出しも受け取りも進まない試行は時間切れになり、送り直しの対象になる(本物の HTTP)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 40, max: 120 }), fc.integer({ min: 0, max: 1 }), fc.integer({ min: 0, max: 1e9 }), async (timeoutMs, retries, n) => {
      server.onRequest = (request) => {
        request.req.resume();
      };
      const real = makeRealQueue({ endpoint: server.endpoint, retries }, { idleTimeoutMs: timeoutMs, retryDelayMs: 1 });
      const name = `pq09-${String(n)}`;
      const started = Date.now();
      const id = real.queue.add({ name, data: bytes(10) });
      await real.queue.onIdle();
      const failed = real.eventsFor(id).find((e) => e.type === 'failed');
      assert.ok(failed?.type === 'failed' && failed.error instanceof TimeoutError);
      assert.ok(Date.now() - started >= timeoutMs * (retries + 1) - 5);
      assert.equal(server.arrivals(`/up/${name}`), retries + 1);
    }),
    { numRuns: 5 },
  );
});

test('PQ-10: 送り直しの前に 250 ms × 2^(n−1)(上限 10 秒)待ち、待つ間も枠を持ち、一時停止中は始めない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 8 }), fc.integer({ min: 1, max: 3 }), async (retries, concurrency) => {
      const h = makeHarness({ retries, concurrency });
      for (let i = 0; i < concurrency + 1; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      for (let n = 1; n <= retries; n++) {
        h.transport.pendingFor('f0').fail();
        await settle();
        assert.ok(h.transport.pending().length + h.timers.pending().length <= concurrency);
        assert.equal(h.transport.countFor(`f${String(concurrency)}`), 0, '待つ間も枠を持つ');
        h.queue.pause();
        h.timers.fireAll();
        await settle();
        assert.equal(h.transport.countFor('f0'), n, '一時停止中は送り直さない');
        h.queue.resume();
      }
      assert.deepEqual(
        h.timers.entries.map((e) => e.ms),
        Array.from({ length: retries }, (_, i) => Math.min(250 * 2 ** i, RETRY_CAP_MS)),
      );
    }),
  );
});

test('PQ-11: add が返す id はすべて異なる(別の待ち行列とも)', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 200 }), (a, b) => {
      const ids = new Set<string>();
      for (const count of [a, b]) {
        const queue = createUploadQueue({ endpoint: BASE });
        queue.pause();
        for (let i = 0; i < count; i++) {
          ids.add(queue.add({ name: `f${String(i)}`, data: new Uint8Array(0) }));
        }
      }
      assert.equal(ids.size, a + b);
    }),
    { numRuns: 20 },
  );
});

test('PQ-12: 同じ name の項目は同時に送られず、add の順に送られる', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.uint8Array({ minLength: 1, maxLength: 5 }), { minLength: 2, maxLength: 6 }), fc.integer({ min: 1, max: 3 }), async (datas, concurrency) => {
      const h = makeHarness({ concurrency });
      for (const data of datas) {
        h.queue.add({ name: 'same', data });
      }
      for (const data of datas) {
        const attempt = h.transport.pendingFor('same');
        assert.ok(sameBytes(attempt.body, data));
        attempt.respond(200);
        await settle();
      }
      assert.equal(h.transport.attempts.length, datas.length);
    }),
  );
});

test('PQ-13: add の後に data を書き換えても、届く本文は add の時点の内容', async () => {
  await fc.assert(
    fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 50 }), fc.integer({ min: 0, max: 255 }), async (data, fill) => {
      const h = makeHarness({ retries: 1 });
      const expected = new Uint8Array(data);
      h.queue.add({ name: 'a', data });
      data.fill(fill);
      assert.ok(sameBytes(h.transport.pendingFor('a').body, expected));
      h.transport.pendingFor('a').fail();
      await settle();
      h.timers.fireAll();
      assert.ok(sameBytes(h.transport.pendingFor('a').body, expected));
    }),
  );
});

const notIntegerArb = fc.oneof(
  fc.double({ noInteger: true }),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
);
const notNumberArb = fc.oneof(fc.string(), fc.constant(null), fc.boolean(), fc.object());

test('PQ-14: 不正な入力はその場で TypeError / RangeError を投げ、待ち行列は変わらない', async () => {
  const create = (options: unknown) => createUploadQueue(options as UploadQueueOptions);
  fc.assert(
    fc.property(
      fc.oneof(notIntegerArb, fc.integer({ max: 0 })),
      fc.oneof(notIntegerArb, fc.integer({ max: -1 })),
      notNumberArb,
      (badConcurrency, badRetries, notNumber) => {
        assert.throws(() => create({ endpoint: BASE, concurrency: badConcurrency }), RangeError);
        assert.throws(() => create({ endpoint: BASE, retries: badRetries }), RangeError);
        assert.throws(() => create({ endpoint: BASE, concurrency: notNumber }), TypeError);
        assert.throws(() => create({ endpoint: BASE, retries: notNumber }), TypeError);
      },
    ),
  );
  fc.assert(
    fc.property(fc.anything().filter((v) => !(v instanceof Uint8Array)), fc.anything().filter((v) => typeof v !== 'string'), (badData, badName) => {
      const h = makeHarness();
      assert.throws(() => h.queue.add({ name: 'a', data: badData } as never), TypeError);
      assert.throws(() => h.queue.add({ name: badName, data: bytes(1) } as never), TypeError);
      assert.throws(() => h.queue.cancel(badName as never), TypeError);
      assert.equal(h.transport.attempts.length, 0);
    }),
  );
});

const segmentArb = fc.string({ unit: 'grapheme', minLength: 1, maxLength: 6 }).filter((s) => !s.includes('/') && s !== '.' && s !== '..');

test('PQ-15: URL は endpoint(末尾の / を除く)+ / + name の各部分を符号化したもの', async () => {
  fc.assert(
    fc.property(fc.array(segmentArb, { minLength: 1, maxLength: 4 }), fc.boolean(), (segments, trailing) => {
      const h = makeHarness({ endpoint: trailing ? `${BASE}/` : BASE });
      h.queue.add({ name: segments.join('/'), data: bytes(1) });
      assert.equal(must(h.transport.attempts[0]).request.url.href, `${BASE}/${segments.map(encodeURIComponent).join('/')}`);
    }),
  );
  fc.assert(
    fc.property(fc.array(segmentArb, { maxLength: 2 }), fc.constantFrom('', '.', '..'), fc.array(segmentArb, { maxLength: 2 }), (before, bad, rest) => {
      const h = makeHarness();
      assert.throws(() => h.queue.add({ name: [...before, bad, ...rest].join('/'), data: bytes(1) }), TypeError);
    }),
  );
});

test('PQ-16: 空のときに呼んだ onIdle はすぐ解決し、再送待ちがあるうちは空ではない', async () => {
  await randomRun(async (ctx) => {
    const retryWaiting = ctx.h.timers.pending().length > 0;
    const idleNow = track(ctx.h.queue.onIdle());
    await settle();
    if (retryWaiting) {
      assert.ok(!idleNow.resolved);
    }
    await drain(ctx.h);
    const idle = track(ctx.h.queue.onIdle());
    for (let i = 0; i < 3; i++) {
      await Promise.resolve();
    }
    assert.ok(idle.resolved);
  });
});

test('PQ-17: onIdle は時計を使わず、時間の上限なく保留する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 1, max: 20 }), async (count, rounds) => {
      const h = makeHarness();
      h.queue.pause();
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const idle = track(h.queue.onIdle());
      await settle(rounds);
      assert.equal(h.timers.entries.length, 0);
      assert.ok(!idle.resolved && !idle.rejected);
      await drain(h);
      await settle();
      assert.ok(idle.resolved);
    }),
  );
});

test('PQ-18: 公開メソッドの中でリスナーは呼ばれず、done のリスナーで add すると onIdle はその項目を待つ', async () => {
  await fc.assert(
    fc.asyncProperty(opsArb(3, 40), async (ops) => {
      let inside = false;
      const h = makeHarness({ concurrency: 2, retries: 1 });
      const guard = (): void => {
        assert.ok(!inside, 'listener called inside a public method');
      };
      h.queue.on('progress', guard);
      h.queue.on('done', guard);
      h.queue.on('failed', guard);
      const call = <T>(fn: () => T): T => {
        inside = true;
        try {
          return fn();
        } finally {
          inside = false;
        }
      };
      const ids: string[] = [];
      for (const op of ops) {
        switch (op.t) {
          case 'add':
            ids.push(call(() => h.queue.add({ name: `n${String(op.name)}`, data: bytes(op.size) })));
            break;
          case 'cancel':
            call(() => h.queue.cancel(ids[op.pick % (ids.length + 1)] ?? 'x'));
            break;
          case 'addCancel':
            call(() => h.queue.cancel(h.queue.add({ name: `n${String(op.name)}`, data: bytes(op.size) })));
            break;
          case 'pause':
            call(() => h.queue.pause());
            break;
          case 'resume':
            call(() => h.queue.resume());
            break;
          case 'idle':
            void call(() => h.queue.onIdle());
            break;
          default: {
            const attempt = h.transport.pending()[0];
            if (attempt !== undefined) {
              attempt.respond(op.t === 'status' ? op.status : 200);
            }
          }
        }
        await settle();
      }
    }),
    { numRuns: RUNS },
  );
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 4 }), async (chain) => {
      const h = makeHarness();
      let added = 0;
      h.queue.on('done', () => {
        if (added < chain) {
          added += 1;
          h.queue.add({ name: `c${String(added)}`, data: bytes(1) });
        }
      });
      h.queue.add({ name: 'c0', data: bytes(1) });
      const idle = track(h.queue.onIdle());
      for (let i = 0; i < chain; i++) {
        h.transport.pending().forEach((a) => a.respond(200));
        await settle();
        assert.ok(!idle.resolved);
      }
      h.transport.pending().forEach((a) => a.respond(200));
      await settle();
      assert.ok(idle.resolved);
    }),
  );
});

test('PQ-19: 知らないイベント名と関数でない listener は TypeError、同じ関数は登録した回数だけ登録の順に呼ぶ', async () => {
  fc.assert(
    fc.property(fc.string().filter((s) => !['progress', 'done', 'failed'].includes(s)), fc.anything().filter((v) => typeof v !== 'function'), (name, notFunction) => {
      const h = makeHarness();
      assert.throws(() => h.queue.on(name as never, () => {}), TypeError);
      assert.throws(() => h.queue.on('done', notFunction as never), TypeError);
    }),
  );
  await fc.assert(
    fc.asyncProperty(fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 8 }), async (registrations) => {
      const h = makeHarness();
      const calls: number[] = [];
      const listeners = [0, 1, 2].map((n) => () => {
        calls.push(n);
      });
      for (const n of registrations) {
        h.queue.on('done', must(listeners[n]));
      }
      h.queue.add({ name: 'a', data: bytes(1) });
      h.transport.pendingFor('a').respond(200);
      await settle();
      assert.deepEqual(calls, registrations);
    }),
  );
});

test('PQ-20: リスナーが投げても残りのリスナーは呼ばれ、待ち行列は進み、onIdle は解決する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }), fc.integer({ min: 1, max: 4 }), async (throwing, count) => {
      const h = makeHarness();
      let calls = 0;
      for (const shouldThrow of throwing) {
        h.queue.on('done', () => {
          calls += 1;
          if (shouldThrow) {
            throw new Error('boom');
          }
        });
      }
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const idle = h.queue.onIdle();
      for (let i = 0; i < count; i++) {
        h.transport.pending().forEach((a) => a.respond(200));
        await settle();
      }
      await idle;
      assert.equal(calls, throwing.length * count);
      assert.equal(h.listenerErrors.length, throwing.filter(Boolean).length * count);
    }),
  );
  const fixture = fileURLToPath(new URL('./fixtures/throwing-listener.ts', import.meta.url));
  const child = spawnSync(process.execPath, [fixture], { encoding: 'utf8', timeout: 20_000 });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /listener boom from fixture/);
});

test('PQ-21: 実行中で静まった後は、送信中 + 再送待ち = min(concurrency, 終わっていない項目の数)。始める順は add の順', async () => {
  await randomRun(
    () => {},
    {
      uniqueNames: true,
      afterStep: (ctx) => {
        if (ctx.paused) {
          return;
        }
        const live = ctx.added.filter((a) => !ctx.cancelled.has(a.id) && !ctx.h.eventsFor(a.id).some((e) => e.type !== 'progress')).length;
        assert.equal(ctx.h.transport.pending().length + ctx.h.timers.pending().length, Math.min(ctx.concurrency, live));
        const firstStarts = ctx.starts.filter((s) => s.firstForItem).map((s) => Number(s.attempt.name.slice(1)));
        assert.deepEqual(firstStarts, [...firstStarts].sort((a, b) => a - b));
      },
    },
  );
});

test('PQ-22: 要求には Content-Type と Content-Length が付く(本物の HTTP)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 1e9 }), async (size, n) => {
      server.onRequest = (request) => {
        request.respondAfterBody(200);
      };
      const real = makeRealQueue({ endpoint: server.endpoint });
      const name = `pq22-${String(n)}`;
      real.queue.add({ name, data: new Uint8Array(size) });
      await real.queue.onIdle();
      const request = must(server.requests.findLast((r) => r.url === `/up/${name}`));
      assert.equal(request.headers['content-type'], 'application/octet-stream');
      assert.equal(request.headers['content-length'], String(size));
      assert.equal(request.body.byteLength, size);
    }),
    { numRuns: 8 },
  );
});

test('PQ-23: 待ち行列の長さに上限はない', async () => {
  fc.assert(
    fc.property(fc.integer({ min: 10_000, max: 12_000 }), (count) => {
      const h = makeHarness();
      h.queue.pause();
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: new Uint8Array(0) });
      }
      h.queue.resume();
      assert.equal(h.transport.pending().length, 2);
    }),
    { numRuns: 2 },
  );
});

test('PQ-24: 2 つの待ち行列は、それぞれ自分の concurrency まで同時に送る', async () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 }), fc.integer({ min: 0, max: 4 }), (c1, c2, extra) => {
      const a = makeHarness({ concurrency: c1 });
      const b = makeHarness({ concurrency: c2 });
      for (let i = 0; i < Math.max(c1, c2) + extra; i++) {
        a.queue.add({ name: `f${String(i)}`, data: bytes(1) });
        b.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      assert.equal(a.transport.pending().length, Math.min(c1, Math.max(c1, c2) + extra));
      assert.equal(b.transport.pending().length, Math.min(c2, Math.max(c1, c2) + extra));
    }),
  );
});
