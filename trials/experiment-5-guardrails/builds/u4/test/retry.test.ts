// ledger.md §1.5 結果と再送

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { retryDelayMs } from '../src/policy.js';
import {
  bytes,
  delay,
  failedError,
  isPendingAfter,
  makeQueue,
  progressOf,
  recordEvents,
  respondSequence,
  respondStatus,
  startServer,
  terminalEvents,
  waitFor,
  within,
} from './helpers.js';

describe('結果と再送', () => {
  test('B-54 試行が失敗 → 再送の判定へ進み、送り直して成功', async () => {
    const server = await startServer(respondSequence([500, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server.close();
    }
  });

  test('B-55 再送しても結果が変わらない失敗(404)→ 送り直さず failed', async () => {
    const server = await startServer(respondStatus(404));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 1);
      assert.equal((failedError(events, id) as Error & { status?: number }).status, 404);
    } finally {
      await server.close();
    }
  });

  test('B-56 送り直した回数 = retries → それ以上送らず failed', async () => {
    const server = await startServer(respondStatus(500));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 2 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 3);
      assert.equal(terminalEvents(events, id)[0]?.type, 'failed');
    } finally {
      await server.close();
    }
  });

  test('B-57(到達不能)試行の回数は 1 + retries を超えない(retries = 0 / 1 / 3)', async () => {
    for (const retries of [0, 1, 3]) {
      const server = await startServer(respondStatus(503));
      try {
        const queue = makeQueue({ endpoint: server.url, retries });
        queue.add({ name: 'x', data: bytes(3) });
        await within(queue.onIdle());
        await delay(30);
        assert.equal(server.requests.length, 1 + retries, `retries=${retries}`);
      } finally {
        await server.close();
      }
    }
  });

  test('B-58 failed は諦めたときに 1 回だけ。試行ごとの失敗では出さない', async () => {
    const server = await startServer(respondStatus(500));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 4);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['failed'],
      );
      assert.equal((failedError(events, id) as Error & { status?: number }).status, 500);
    } finally {
      await server.close();
    }
  });

  test('B-59 送り直す前に待つ: n 回目の前に retryDelayMs(n) 待つ。既定は 0.5 秒から倍々、上限 10 秒', async () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5, 6, 7, 20].map(retryDelayMs),
      [500, 1000, 2000, 4000, 8000, 10000, 10000, 10000],
    );
    const calls: number[] = [];
    const server = await startServer(respondStatus(500));
    try {
      const queue = makeQueue(
        { endpoint: server.url, retries: 2 },
        {
          retryDelayMs: (n) => {
            calls.push(n);
            return 60 * n;
          },
        },
      );
      queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.deepEqual(calls, [1, 2]);
      const [first, second, third] = server.requests.map((r) => r.startedAt);
      assert.ok(first !== undefined && second !== undefined && third !== undefined);
      assert.ok(second - first >= 50, `1 回目の待ち ${second - first}ms`);
      assert.ok(third - second >= 110, `2 回目の待ち ${third - second}ms`);
    } finally {
      await server.close();
    }
  });

  test('B-60 再送待ちの間も枠を持ち、onIdle() からは送信中とみなす', async () => {
    const server = await startServer(respondSequence([500, 200, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1, retries: 1 }, { retryDelayMs: () => 150 });
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      const idle = queue.onIdle();
      assert.ok(await isPendingAfter(idle, 60));
      assert.equal(server.requests.length, 1);
      await within(idle);
      assert.equal(server.requests.length, 3);
    } finally {
      await server.close();
    }
  });

  test('B-61 再送待ちが明けた時点で pause 中 → resume まで送り直さない', async () => {
    const server = await startServer(respondSequence([500, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { retryDelayMs: () => 30 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      queue.pause();
      await delay(150);
      assert.equal(server.requests.length, 1);
      assert.equal(terminalEvents(events, id).length, 0);
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(terminalEvents(events, id)[0]?.type, 'done');
    } finally {
      await server.close();
    }
  });

  test('B-62(到達不能)再送待ちの間に取消 → タイマーは止まり、送り直さない', async () => {
    const server = await startServer(respondStatus(500));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 }, { retryDelayMs: () => 50 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      await delay(10);
      queue.cancel(id);
      await within(queue.onIdle());
      await delay(150);
      assert.equal(server.requests.length, 1);
      assert.equal(failedError(events, id).name, 'AbortError');
      assert.equal(terminalEvents(events, id).length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-63 成功したら done をちょうど 1 回', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const ids = [queue.add({ name: 'a', data: bytes(3) }), queue.add({ name: 'b', data: bytes(0) })];
      await within(queue.onIdle());
      await delay(30);
      for (const id of ids) {
        assert.deepEqual(
          terminalEvents(events, id).map((e) => e.type),
          ['done'],
        );
      }
    } finally {
      await server.close();
    }
  });

  test('B-64 / B-115(到達不能)打ち切った試行(タイムアウト後)の応答が後から届いても捨て、待ち行列には古い試行の結果が届かない', async () => {
    const server = await startServer(async ({ res, readBody, index }) => {
      await readBody();
      if (index === 0) {
        await delay(200); // タイムアウトの後で応答
      }
      res.writeHead(200);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { timeoutMs: 80 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      await delay(250);
      assert.equal(server.requests.length, 2);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server.close();
    }
  });

  test('B-65 送り直すと progress の sent は 0 から数え直す', async () => {
    const server = await startServer(respondSequence([500, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { chunkSize: 4 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(10) });
      await within(queue.onIdle());
      assert.deepEqual(
        progressOf(events, id).map((p) => p.sent),
        [4, 8, 10, 4, 8, 10],
      );
    } finally {
      await server.close();
    }
  });

  test('B-125 / B-121(到達不能)成功・再送する失敗・再送しない失敗のどれも、done か failed のどちらか 1 回で終わる', async () => {
    const statuses = [200, 503, 404, 302];
    const server = await startServer(async ({ res, readBody, record }) => {
      await readBody();
      const n = Number(record.url.slice(1));
      res.writeHead(statuses[n] ?? 200);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 });
      const events = recordEvents(queue);
      const ids = statuses.map((_, i) => queue.add({ name: String(i), data: bytes(2) }));
      await within(queue.onIdle());
      assert.deepEqual(
        ids.map((id) => terminalEvents(events, id).map((e) => e.type)),
        [['done'], ['failed'], ['failed'], ['failed']],
      );
    } finally {
      await server.close();
    }
  });
});
