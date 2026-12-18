// ledger.md §1.9 完了待ち onIdle()

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bytes, controlledResponder, delay, isPendingAfter, makeQueue, recordEvents, respondSequence, respondStatus, startServer, waitFor, within } from './helpers.js';

describe('onIdle', () => {
  test('B-91 一度も add していない / すべて終わった後 → 直ちに解決する', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      await within(queue.onIdle(), 200, 'empty queue');
      queue.add({ name: 'a', data: bytes(3) });
      await within(queue.onIdle());
      await within(queue.onIdle(), 200, 'after all done');
    } finally {
      await server.close();
    }
  });

  test('B-91 pause 中でも、待機中・送信中のものがなければ解決する', async () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    queue.pause();
    await within(queue.onIdle(), 200, 'paused and empty');
  });

  test('B-92 複数の onIdle() は、idle になったときにすべて解決する', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.add({ name: 'a', data: bytes(3) });
      const waiters = [queue.onIdle(), queue.onIdle(), queue.onIdle()];
      await within(Promise.all(waiters));
    } finally {
      await server.close();
    }
  });

  test('B-93 待ち行列が空でない(実行中)→ 解決しない', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      control.release(0);
      await waitFor(() => server.requests.length === 2);
      const idle = queue.onIdle();
      assert.ok(await isPendingAfter(idle, 50));
      control.releaseAll();
      await within(idle);
    } finally {
      await server.close();
    }
  });

  test('B-94 pause 中で待ち行列が空でない → resume まで解決しない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      queue.add({ name: 'a', data: bytes(3) });
      const idle = queue.onIdle();
      assert.ok(await isPendingAfter(idle, 80));
      queue.resume();
      await within(idle);
    } finally {
      await server.close();
    }
  });

  test('B-95 送信中のものがある → 解決しない', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.add({ name: 'a', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      const idle = queue.onIdle();
      assert.ok(await isPendingAfter(idle, 50));
      control.releaseAll();
      await within(idle);
    } finally {
      await server.close();
    }
  });

  test('B-96 再送待ちのものがある → 送信中とみなし、解決しない', async () => {
    const server = await startServer(respondSequence([500, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { retryDelayMs: () => 150 });
      queue.add({ name: 'a', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      await delay(20);
      const idle = queue.onIdle();
      assert.ok(await isPendingAfter(idle, 50));
      await within(idle);
      assert.equal(server.requests.length, 2);
    } finally {
      await server.close();
    }
  });

  test('B-97 待ちに上限を置かない: pause したままなら、時間がたっても reject せず待ち続ける', async () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    queue.pause();
    const id = queue.add({ name: 'a', data: bytes(3) });
    const idle = queue.onIdle();
    assert.ok(await isPendingAfter(idle, 300));
    queue.cancel(id); // 後始末
    await within(idle);
  });

  test('B-98 失敗したファイルがあっても reject せず解決する', async () => {
    const server = await startServer(respondStatus(404));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      queue.add({ name: 'a', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(events.filter((e) => e.type === 'failed').length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-99 解決は最後の done / failed のリスナーが戻った後', async () => {
    const server = await startServer(respondSequence([200, 404]));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      const order: string[] = [];
      queue.on('done', () => order.push('done'));
      queue.on('failed', () => order.push('failed'));
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await within(queue.onIdle().then(() => order.push('idle')));
      assert.deepEqual(order, ['done', 'failed', 'idle']);
    } finally {
      await server.close();
    }
  });
});
