// ledger.md §1.6 取消 cancel(id)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  bytes,
  controlledResponder,
  delay,
  failedError,
  makeQueue,
  microtask,
  recordEvents,
  respondSequence,
  respondStatus,
  startServer,
  terminalEvents,
  waitFor,
  within,
} from './helpers.js';

describe('cancel', () => {
  test('B-66 id が string でない(数値 / undefined / null)→ TypeError', () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    for (const id of [1, undefined, null]) {
      assert.throws(() => queue.cancel(id as unknown as string), TypeError);
    }
  });

  test('B-67 未知の id / 別の待ち行列の id → 何もしない(例外なし、通知なし、他の待ち行列は影響なし)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const q1 = makeQueue({ endpoint: server.url });
      const q2 = makeQueue({ endpoint: server.url });
      const events1 = recordEvents(q1);
      const events2 = recordEvents(q2);
      q2.pause();
      const otherId = q2.add({ name: 'other', data: bytes(3) });
      q1.cancel('no-such-id');
      q1.cancel(otherId);
      await delay(20);
      assert.equal(events1.length, 0);
      assert.equal(events2.length, 0);
      q2.resume();
      await within(q2.onIdle());
      assert.equal(terminalEvents(events2, otherId)[0]?.type, 'done');
    } finally {
      await server.close();
    }
  });

  test('B-68 待機中を取消 → 待ち行列から除き、送らない。failed(AbortError)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      queue.pause();
      const id = queue.add({ name: 'q', data: bytes(3) });
      queue.cancel(id);
      queue.resume();
      await within(queue.onIdle());
      await delay(30);
      assert.equal(server.requests.length, 0);
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-69 送信中を取消 → 要求を中断する(サーバ側で接続が閉じる)', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 's', data: bytes(10) });
      await waitFor(() => server.requests.length === 1);
      queue.cancel(id);
      await within(queue.onIdle());
      await waitFor(() => server.requests[0]?.closed === true, 5_000, 'server saw close');
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-74 中断による失敗は再送しない(retries 3 でも要求は 1 回)', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 's', data: bytes(10) });
      await waitFor(() => server.requests.length === 1);
      queue.cancel(id);
      await within(queue.onIdle());
      await delay(100);
      assert.equal(server.requests.length, 1);
      assert.equal(terminalEvents(events, id).length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-69 本文の書き込み中に progress のリスナーから取消 → 残りの本文を送らない', async () => {
    const server = await startServer(({ req }) => {
      req.resume();
    });
    try {
      const queue = makeQueue({ endpoint: server.url }, { chunkSize: 1024 });
      const events = recordEvents(queue);
      const total = 1024 * 100;
      const id = queue.add({ name: 'w', data: bytes(total) });
      queue.on('progress', (e) => {
        if (e.sent >= 3 * 1024) {
          queue.cancel(e.id);
        }
      });
      await within(queue.onIdle());
      const sents = events.filter((e) => e.type === 'progress').map((e) => (e.type === 'progress' ? e.sent : 0));
      assert.equal(Math.max(...sents), 3 * 1024, '取消の後に progress は出ない');
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-70 再送待ちを取消 → 待ちをやめ、再送しない', async () => {
    const server = await startServer(respondStatus(503));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 }, { retryDelayMs: () => 80 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'r', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      await delay(20);
      queue.cancel(id);
      await within(queue.onIdle());
      await delay(150);
      assert.equal(server.requests.length, 1);
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-119 再送保留(pause 中に待ちが明けた)を取消 → resume しても送り直さない', async () => {
    const server = await startServer(respondSequence([500, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { retryDelayMs: () => 20 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'h', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      queue.pause();
      await delay(80); // 待ちが明けて保留になる
      queue.cancel(id);
      queue.resume();
      await within(queue.onIdle());
      await delay(50);
      assert.equal(server.requests.length, 1);
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-71 完了・失敗した後の取消 → 何もしない(done / failed のリスナーの中からの取消も含む)', async () => {
    const server = await startServer(respondSequence([200, 404]));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      const events = recordEvents(queue);
      queue.on('done', (e) => queue.cancel(e.id));
      queue.on('failed', (e) => queue.cancel(e.id));
      const ok = queue.add({ name: 'ok', data: bytes(3) });
      const ng = queue.add({ name: 'ng', data: bytes(3) });
      await within(queue.onIdle());
      queue.cancel(ok);
      queue.cancel(ng);
      await delay(30);
      assert.deepEqual(
        terminalEvents(events, ok).map((e) => e.type),
        ['done'],
      );
      assert.deepEqual(
        terminalEvents(events, ng).map((e) => e.type),
        ['failed'],
      );
      assert.equal(failedError(events, ng).name, 'HttpError');
    } finally {
      await server.close();
    }
  });

  test('B-72 二重の取消 → 通知は 1 回', async () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    const events = recordEvents(queue);
    queue.pause();
    const id = queue.add({ name: 'd', data: bytes(3) });
    queue.cancel(id);
    queue.cancel(id);
    await within(queue.onIdle());
    queue.cancel(id);
    await delay(20);
    assert.equal(terminalEvents(events, id).length, 1);
  });

  test('B-73 取消は failed で通知する: error は Error で name が AbortError', async () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    const events = recordEvents(queue);
    queue.pause();
    const id = queue.add({ name: 'n', data: bytes(3) });
    queue.cancel(id);
    await within(queue.onIdle());
    const error = failedError(events, id);
    assert.ok(error instanceof Error);
    assert.equal(error.name, 'AbortError');
  });

  test('B-75 送信中の取消: サーバがすでに本文を受け取っていても、待ち行列は failed(AbortError)とする', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const data = bytes(1000);
      const id = queue.add({ name: 'saved', data });
      await waitFor(() => server.requests[0]?.complete === true, 5_000, 'body received');
      queue.cancel(id);
      await within(queue.onIdle());
      assert.equal(server.requests[0]?.body.length, 1000, 'サーバは本文を受け取っている');
      assert.equal(failedError(events, id).name, 'AbortError');
    } finally {
      await server.close();
    }
  });

  test('B-76 取消と応答が重なる: 応答の処理が先なら done(後の取消は何もしない)、取消が先なら後の応答は捨てる', async () => {
    // 応答が先
    const server1 = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server1.url });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'a', data: bytes(3) });
      queue.on('done', () => queue.cancel(id));
      await within(queue.onIdle());
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server1.close();
    }
    // 取消が先
    const control = controlledResponder();
    const server2 = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server2.url });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => server2.requests[0]?.complete === true, 5_000, 'body received');
      queue.cancel(id);
      control.release(0, 200);
      await within(queue.onIdle());
      await delay(50);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => [e.type, e.type === 'failed' ? e.error.name : '']),
        [['failed', 'AbortError']],
      );
    } finally {
      await server2.close();
    }
  });

  test('B-117 cancel の中では通知しない。次のマイクロタスクで通知し、onIdle() はその後に解決する', async () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    const order: string[] = [];
    queue.on('failed', () => order.push('failed'));
    queue.pause();
    const id = queue.add({ name: 'c', data: bytes(3) });
    queue.cancel(id);
    assert.equal(order.length, 0, 'cancel の中では通知しない');
    const idle = queue.onIdle().then(() => order.push('idle'));
    await microtask();
    await within(idle);
    assert.deepEqual(order, ['failed', 'idle']);
  });

  test('B-122(到達不能)すべての状態(待機中・送信中・再送待ち・再送保留・通知中・取消済み)で cancel は例外なく終わる', async () => {
    const control = controlledResponder();
    const server = await startServer(async (ctx) => {
      if (ctx.record.url === '/retry') {
        await ctx.readBody();
        ctx.res.writeHead(503);
        ctx.res.end();
        return;
      }
      await control.responder(ctx);
    });
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 3, retries: 2 }, { retryDelayMs: () => 40 });
      const events = recordEvents(queue);
      queue.on('done', (e) => queue.cancel(e.id));
      const sending = queue.add({ name: 'sending', data: bytes(3) });
      const retry = queue.add({ name: 'retry', data: bytes(3) });
      const finishing = queue.add({ name: 'finishing', data: bytes(3) });
      const queued = queue.add({ name: 'queued', data: bytes(3) });
      await waitFor(() => server.requests.length >= 3);
      control.release(server.requests.findIndex((r) => r.url === '/finishing'));
      await waitFor(() => terminalEvents(events, finishing).length === 1);
      assert.doesNotThrow(() => {
        queue.cancel(queued);
        queue.cancel(sending);
        queue.cancel(retry);
        queue.cancel(retry);
      });
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(terminalEvents(events).length, 4);
    } finally {
      await server.close();
    }
  });
});
