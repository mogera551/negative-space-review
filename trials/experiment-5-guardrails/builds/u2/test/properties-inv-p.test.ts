// SPEC.md 6.2 の不変条件(INV)と 6.3 の遷移の性質(P)の性質テスト。
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import fc from 'fast-check';
import type { UploadQueueOptions } from '../src/types.ts';
import { bytes, makeHarness, must, sameBytes, settle, track } from './helpers/fake.ts';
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

/** 乱数の操作列の性質: 各手順の後と、試行が始まるたびに check を呼ぶ。 */
async function scenarioProperty(
  check: (ctx: ScenarioContext) => void,
  options: { uniqueNames?: boolean; onStart?: (ctx: ScenarioContext) => void; atEnd?: (ctx: ScenarioContext) => void } = {},
): Promise<void> {
  await fc.assert(
    fc.asyncProperty(configArb, opsArb(4, 50), async (config, ops) => {
      const ctx = await runScenario(
        {
          ...config,
          uniqueNames: options.uniqueNames ?? false,
          afterStep: check,
          ...(options.onStart === undefined ? {} : { onStart: options.onStart }),
        },
        ops,
      );
      options.atEnd?.(ctx);
    }),
    { numRuns: RUNS },
  );
}

// ---- 6.2 不変条件 ----

test('INV-01: 同時に開いている要求は concurrency 以下', async () => {
  const check = (ctx: ScenarioContext): void => {
    assert.ok(ctx.h.transport.pending().length + ctx.h.timers.pending().length <= ctx.concurrency);
  };
  await scenarioProperty(check, { onStart: check });
});

test('INV-01: 本物の HTTP でも同時に開く要求は concurrency 以下', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 8 }), async (concurrency, count) => {
      server.maxOpen = 0;
      server.onRequest = (request) => {
        setTimeout(() => request.respondAfterBody(200), 5);
      };
      const real = makeRealQueue({ endpoint: server.endpoint, concurrency });
      for (let i = 0; i < count; i++) {
        real.queue.add({ name: `inv01-${String(i)}`, data: bytes(100) });
      }
      await real.queue.onIdle();
      assert.ok(server.maxOpen <= concurrency, `maxOpen ${String(server.maxOpen)}`);
    }),
    { numRuns: 8 },
  );
});

test('INV-02: 一時停止中は、まだ一度も送っていない項目を送り始めない', async () => {
  await scenarioProperty(() => {}, {
    uniqueNames: true,
    atEnd: (ctx) => {
      for (const start of ctx.starts) {
        assert.ok(!(start.paused && start.firstForItem), `paused start of ${start.attempt.name}`);
      }
    },
  });
});

test('INV-03: 1 項目の試行は retries + 1 回まで', async () => {
  await scenarioProperty(
    (ctx) => {
      for (const added of ctx.added) {
        assert.ok(ctx.h.transport.countFor(added.name) <= ctx.retries + 1);
      }
    },
    { uniqueNames: true },
  );
});

test('INV-03: 本物の HTTP で、retries を省くと試行は 4 回まで', async () => {
  server.onRequest = (request) => {
    request.respondAfterBody(503);
  };
  const real = makeRealQueue({ endpoint: server.endpoint }, { retryDelayMs: 1 });
  real.queue.add({ name: 'inv03', data: bytes(10) });
  await real.queue.onIdle();
  assert.equal(server.arrivals('/up/inv03'), 4);
});

test('INV-04: 要求は PUT で、パスは endpoint + / + name、本文は add の data', async () => {
  await scenarioProperty(() => {}, {
    uniqueNames: true,
    atEnd: (ctx) => {
      for (const attempt of ctx.h.transport.attempts) {
        const added = must(ctx.added.find((a) => a.name === attempt.name));
        assert.equal(attempt.request.url.href, `http://fake.test/up/${added.name}`);
        assert.ok(sameBytes(attempt.body, added.data));
      }
    },
  });
});

test('INV-04: 本物の HTTP でも method・パス・本文がそろう', async () => {
  await fc.assert(
    fc.asyncProperty(fc.uint8Array({ maxLength: 3000 }), fc.integer({ min: 0, max: 1_000_000 }), async (data, n) => {
      server.onRequest = (request) => {
        request.respondAfterBody(200);
      };
      const real = makeRealQueue({ endpoint: `${server.endpoint}/` }, { chunkSize: 512 });
      const name = `inv04-${String(n)}`;
      real.queue.add({ name, data });
      await real.queue.onIdle();
      const request = must(server.requests.findLast((r) => r.url === `/up/${name}`));
      assert.equal(request.method, 'PUT');
      assert.ok(request.bodyComplete);
      assert.ok(sameBytes(new Uint8Array(request.body), data));
    }),
    { numRuns: 10 },
  );
});

test('INV-05: onIdle が解決した時点で開いている要求はなく、add も resume もなければ新しい要求は来ない', async () => {
  await scenarioProperty(() => {}, {
    atEnd: (ctx) => {
      for (const call of ctx.idle) {
        const at = call.atResolve;
        if (at === undefined) {
          continue;
        }
        assert.equal(at.pendingAttempts, 0);
        assert.equal(at.pendingTimers, 0);
        const resumes = [...ctx.added.map((a) => a.step), ...ctx.resumeSteps];
        for (const start of ctx.starts.filter((s) => s.step > at.step)) {
          assert.ok(
            resumes.some((step) => step > at.step && step <= start.step),
            `start at ${String(start.step)} after idle at ${String(at.step)}`,
          );
        }
      }
    },
  });
});

test('INV-05: 本物の HTTP でも onIdle の解決時に開いている要求はない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 6 }), async (count) => {
      server.onRequest = (request) => {
        setTimeout(() => request.respondAfterBody(200), 3);
      };
      const real = makeRealQueue({ endpoint: server.endpoint, concurrency: 2 });
      for (let i = 0; i < count; i++) {
        real.queue.add({ name: `inv05-${String(i)}`, data: bytes(50) });
      }
      await real.queue.onIdle();
      assert.equal(server.openCount, 0);
    }),
    { numRuns: 8 },
  );
});

test('INV-06: イベントの形が正しく、id は add が返した値', async () => {
  await scenarioProperty((ctx) => {
    const ids = new Set(ctx.added.map((a) => a.id));
    for (const event of ctx.h.events) {
      assert.ok(ids.has(event.id));
      switch (event.type) {
        case 'progress':
          assert.deepEqual(Object.keys(event).sort(), ['id', 'sent', 'total', 'type']);
          assert.equal(typeof event.sent, 'number');
          assert.equal(typeof event.total, 'number');
          break;
        case 'done':
          assert.deepEqual(Object.keys(event).sort(), ['id', 'type']);
          break;
        case 'failed':
          assert.ok(event.error instanceof Error);
          break;
      }
    }
  });
});

test('INV-07: onIdle の Promise は reject しない', async () => {
  await scenarioProperty((ctx) => {
    assert.ok(ctx.idle.every((call) => !call.tracked.rejected));
  });
});

test('INV-08: 成功した項目は再び送らない', async () => {
  const counts = new Map<string, number>();
  await scenarioProperty(
    (ctx) => {
      if (ctx.step === 1) {
        counts.clear();
      }
      for (const event of ctx.h.events.filter((e) => e.type === 'done')) {
        const name = must(ctx.added.find((a) => a.id === event.id)).name;
        const now = ctx.h.transport.countFor(name);
        const before = counts.get(name);
        if (before === undefined) {
          counts.set(name, now);
        } else {
          assert.equal(now, before, `${name} sent again after done`);
        }
      }
    },
    { uniqueNames: true },
  );
});

test('INV-09: 1 項目について同時に開いている要求は 1 つまで', async () => {
  await scenarioProperty((ctx) => {
    const names = ctx.h.transport.pending().map((a) => a.name);
    assert.equal(new Set(names).size, names.length);
  });
});

// ---- 6.3 遷移の性質 ----

const retriesArb = fc.option(fc.integer({ min: 0, max: 5 }), { nil: undefined });
const withRetries = (retries: number | undefined): Partial<UploadQueueOptions> => (retries === undefined ? {} : { retries });

test('P-01: 通信の失敗が続くと、ちょうど retries + 1 回送ってやめる', async () => {
  await fc.assert(
    fc.asyncProperty(retriesArb, async (retries) => {
      const h = makeHarness(withRetries(retries));
      const id = h.queue.add({ name: 'a', data: bytes(3) });
      for (let i = 0; i < 20 && h.transport.pending().length + h.timers.pending().length > 0; i++) {
        h.transport.pending().forEach((a) => a.fail());
        await settle();
        h.timers.fireAll();
        await settle();
      }
      assert.equal(h.transport.countFor('a'), (retries ?? 3) + 1);
      assert.equal(h.eventsFor(id).filter((e) => e.type === 'failed').length, 1);
    }),
  );
});

test('P-01: 本物の HTTP で接続を壊し続けると retries + 1 回でやめる', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 2 }), fc.integer({ min: 0, max: 1e9 }), async (retries, n) => {
      server.onRequest = (request) => {
        request.destroy();
      };
      const real = makeRealQueue({ endpoint: server.endpoint, retries }, { retryDelayMs: 1 });
      const name = `p01-${String(n)}`;
      real.queue.add({ name, data: bytes(10) });
      await real.queue.onIdle();
      await server.quiet(30);
      assert.equal(server.arrivals(`/up/${name}`), retries + 1);
    }),
    { numRuns: 6 },
  );
});

test('P-02: k 回失敗した後に成功すると k + 1 回でやめる', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 5 }).chain((retries) => fc.tuple(fc.constant(retries), fc.integer({ min: 0, max: retries }))),
      async ([retries, k]) => {
        const h = makeHarness({ retries });
        const id = h.queue.add({ name: 'a', data: bytes(3) });
        for (let i = 0; i < k; i++) {
          h.transport.pendingFor('a').fail();
          await settle();
          h.timers.fireAll();
        }
        h.transport.pendingFor('a').respond(200);
        await settle();
        assert.equal(h.transport.countFor('a'), k + 1);
        assert.equal(h.timers.pending().length, 0);
        assert.equal(h.eventsFor(id).at(-1)?.type, 'done');
      },
    ),
  );
});

test('P-03: 一時停止中に add した項目は送られない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 10 }), configArb, async (count, config) => {
      const h = makeHarness(config);
      h.queue.pause();
      for (let i = 0; i < count; i++) {
        assert.equal(typeof h.queue.add({ name: `f${String(i)}`, data: bytes(1) }), 'string');
      }
      await settle();
      assert.equal(h.transport.attempts.length, 0);
    }),
  );
});

test('P-04: resume すると送信が再開し、やがて全部送られる', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 10 }), configArb, async (count, config) => {
      const h = makeHarness(config);
      h.queue.pause();
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const idle = h.queue.onIdle();
      h.queue.resume();
      for (let i = 0; i < count; i++) {
        h.transport.pending().forEach((a) => a.respond(200));
        await settle();
      }
      await idle;
      for (let i = 0; i < count; i++) {
        assert.equal(h.transport.countFor(`f${String(i)}`), 1);
      }
    }),
  );
});

test('P-05: pause は送信中の要求を止めない(本物の HTTP)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 1e9 }), async (size, n) => {
      const held: Array<() => void> = [];
      server.onRequest = (request) => {
        request.req.resume();
        held.push(() => request.respondAfterBody(200));
      };
      const real = makeRealQueue({ endpoint: server.endpoint });
      const name = `p05-${String(n)}`;
      const id = real.queue.add({ name, data: bytes(size) });
      await server.waitFor(() => held.length === 1);
      real.queue.pause();
      await server.quiet(30);
      const request = must(server.requests.findLast((r) => r.url === `/up/${name}`));
      assert.ok(!request.closed);
      must(held[0])();
      await real.queue.onIdle();
      assert.ok(!request.closedEarly);
      assert.equal(real.eventsFor(id).at(-1)?.type, 'done');
    }),
    { numRuns: 6 },
  );
});

test('P-06: pause を何回呼んでも resume 1 回で再開する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 6 }), async (times) => {
      const h = makeHarness();
      for (let i = 0; i < times; i++) {
        h.queue.pause();
      }
      h.queue.add({ name: 'a', data: bytes(1) });
      h.queue.resume();
      assert.equal(h.transport.attempts.length, 1);
    }),
  );
});

test('P-07: 実行中の resume は何も変えない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 4 }), async (concurrency, extra, times) => {
      const h = makeHarness({ concurrency });
      for (let i = 0; i < concurrency + extra; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const before = h.transport.attempts.length;
      for (let i = 0; i < times; i++) {
        h.queue.resume();
      }
      await settle();
      assert.equal(h.transport.attempts.length, before);
    }),
  );
});

test('P-08: 一時停止中でも、空になれば onIdle は解決する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), async (count) => {
      const h = makeHarness({ concurrency: 3 });
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      h.queue.pause();
      const idle = track(h.queue.onIdle());
      h.transport.pending().forEach((a) => a.respond(200));
      await settle();
      assert.ok(idle.resolved);
    }),
  );
});

test('P-09: 一時停止中に待ちが残っていると onIdle は解決せず、resume して終われば解決する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 5 }), async (count) => {
      const h = makeHarness();
      h.queue.pause();
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const idle = track(h.queue.onIdle());
      await settle();
      assert.ok(!idle.resolved);
      h.queue.resume();
      for (let i = 0; i < count; i++) {
        h.transport.pending().forEach((a) => a.respond(200));
        await settle();
      }
      assert.ok(idle.resolved);
    }),
  );
});

test('P-10: 送信中のものがあると onIdle は解決しない', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), async (count) => {
      const h = makeHarness({ concurrency: 3 });
      for (let i = 0; i < count; i++) {
        h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
      }
      const idle = track(h.queue.onIdle());
      const pending = h.transport.pending();
      for (const attempt of pending.slice(0, -1)) {
        attempt.respond(200);
      }
      await settle();
      assert.ok(!idle.resolved);
      must(pending.at(-1)).respond(200);
      await settle();
      assert.ok(idle.resolved);
    }),
  );
});

test('P-11: onIdle を何回呼んでも、空になればどれも解決する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 10 }), async (calls) => {
      const h = makeHarness();
      h.queue.add({ name: 'a', data: bytes(1) });
      const tracked = Array.from({ length: calls }, () => track(h.queue.onIdle()));
      h.transport.pendingFor('a').respond(200);
      await settle();
      assert.ok(tracked.every((t) => t.resolved));
    }),
  );
});

test('P-12: 失敗した項目があっても onIdle は解決する', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 3 }), fc.constantFrom(400, 404, 500, 503), async (retries, status) => {
      const h = makeHarness({ retries });
      h.queue.add({ name: 'a', data: bytes(1) });
      const idle = track(h.queue.onIdle());
      for (let i = 0; i <= retries; i++) {
        h.transport.pending().forEach((a) => a.respond(status));
        await settle();
        h.timers.fireAll();
      }
      await settle();
      assert.ok(idle.resolved && !idle.rejected);
    }),
  );
});

test('P-13: add は string を返す(実行中・一時停止中)', async () => {
  await fc.assert(
    fc.property(fc.boolean(), fc.integer({ min: 1, max: 5 }), (paused, count) => {
      const h = makeHarness();
      if (paused) {
        h.queue.pause();
      }
      for (let i = 0; i < count; i++) {
        assert.equal(typeof h.queue.add({ name: `f${String(i)}`, data: bytes(1) }), 'string');
      }
    }),
  );
});
