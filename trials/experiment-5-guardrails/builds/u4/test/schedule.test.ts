// ledger.md §1.3 送信の開始(スケジューリング)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  bytes,
  controlledResponder,
  delay,
  makeQueue,
  recordEvents,
  respondSequence,
  respondStatus,
  startServer,
  terminalEvents,
  waitFor,
  within,
} from './helpers.js';

describe('送信の開始', () => {
  test('B-34 pause 中 → 新しい送信を始めない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await delay(80);
      assert.equal(server.requests.length, 0);
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
    } finally {
      await server.close();
    }
  });

  test('B-35 送信中の数 = concurrency → それ以上始めない。1 本終わるごとに次を始める', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      for (const name of ['a', 'b', 'c']) {
        queue.add({ name, data: bytes(3) });
      }
      await waitFor(() => server.requests.length === 1);
      await delay(50);
      assert.equal(server.requests.length, 1);
      control.release(0);
      await waitFor(() => server.requests.length === 2);
      await delay(50);
      assert.equal(server.requests.length, 2);
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(server.maxActive, 1);
      assert.deepEqual(
        server.requests.map((r) => r.url),
        ['/a', '/b', '/c'],
        '追加順に始める(A-04)',
      );
    } finally {
      await server.close();
    }
  });

  test('B-36(到達不能)送信中の数は concurrency を超えない: 12 件・遅さがまちまちでも同時は 3 本まで', async () => {
    const server = await startServer(async ({ res, readBody, index }) => {
      await readBody();
      await delay((index * 7) % 30);
      res.writeHead(index % 4 === 0 ? 503 : 200);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 3, retries: 1 });
      const events = recordEvents(queue);
      for (let i = 0; i < 12; i += 1) {
        queue.add({ name: `f${i}`, data: bytes(1000 + i) });
      }
      await within(queue.onIdle());
      assert.equal(server.maxActive, 3);
      assert.equal(terminalEvents(events).length, 12);
    } finally {
      await server.close();
    }
  });

  test('B-37 待ち行列が空 → 何も始めない(終わった後に余分な要求を出さない)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.add({ name: 'only', data: bytes(3) });
      await within(queue.onIdle());
      await delay(50);
      assert.equal(server.requests.length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-38 枠が空いていても始められるものがない(全部が同名待ち)→ 何も始めない', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 3 });
      for (let i = 0; i < 3; i += 1) {
        queue.add({ name: 'same', data: new Uint8Array([i]) });
      }
      await waitFor(() => server.requests.length === 1);
      await delay(50);
      assert.equal(server.requests.length, 1, '枠は 2 つ空いているが同名なので始めない');
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(server.maxActive, 1);
      assert.deepEqual(
        server.requests.map((r) => r.body[0]),
        [0, 1, 2],
      );
    } finally {
      await server.close();
    }
  });

  test('B-39 先頭が同名待ち → 飛ばして後ろの別 name を始める', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 2 });
      queue.add({ name: 'x', data: new Uint8Array([1]) });
      queue.add({ name: 'x', data: new Uint8Array([2]) });
      queue.add({ name: 'z', data: new Uint8Array([3]) });
      await waitFor(() => server.requests.length === 2);
      assert.deepEqual(
        server.requests.map((r) => r.url),
        ['/x', '/z'],
      );
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 3);
    } finally {
      await server.close();
    }
  });

  test('B-109 待機中でないもの(送信中・再送待ち)は候補にしない: 各ファイルの初回は 1 回だけ始まる', async () => {
    const server = await startServer(respondSequence([500, 200, 200, 200, 200, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 2 }, { retryDelayMs: () => 30 });
      const events = recordEvents(queue);
      for (let i = 0; i < 5; i += 1) {
        queue.add({ name: `n${i}`, data: bytes(4) });
      }
      await within(queue.onIdle());
      const counts = new Map<string, number>();
      for (const r of server.requests) {
        counts.set(r.url, (counts.get(r.url) ?? 0) + 1);
      }
      assert.equal(server.requests.length, 6, '5 件 + 送り直し 1 回');
      assert.equal(counts.get('/n0'), 2);
      for (const url of ['/n1', '/n2', '/n3', '/n4']) {
        assert.equal(counts.get(url), 1, url);
      }
      assert.equal(terminalEvents(events).length, 5);
    } finally {
      await server.close();
    }
  });

  test('B-110 resume 後、保留していた送り直しを、待機中の新しいファイルより先に始める', async () => {
    let queueRef: ReturnType<typeof makeQueue> | undefined;
    const server = await startServer(async ({ res, readBody, index }) => {
      await readBody();
      if (index === 0) {
        queueRef?.pause(); // 最初の失敗の直前に pause
        res.writeHead(500);
      } else {
        res.writeHead(200);
      }
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1, retries: 1 }, { retryDelayMs: () => 20 });
      queueRef = queue;
      const events = recordEvents(queue);
      const a = queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => events.length > 0 || server.requests.length === 1);
      await delay(100); // 再送待ちが明けても pause 中なので保留
      assert.equal(server.requests.length, 1);
      queue.resume();
      await within(queue.onIdle());
      assert.deepEqual(
        server.requests.map((r) => r.url),
        ['/a', '/a', '/b'],
      );
      assert.equal(terminalEvents(events, a)[0]?.type, 'done');
    } finally {
      await server.close();
    }
  });

  test('B-124 / B-60 再送待ちのファイルは枠を使う(待機中のファイルを始めない)。終端になったら枠を返す', async () => {
    const server = await startServer(respondSequence([500, 200, 200]));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1, retries: 1 }, { retryDelayMs: () => 150 });
      const events = recordEvents(queue);
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      await delay(80); // a の再送待ちの最中
      assert.equal(server.requests.length, 1, 'b は始まらない');
      await within(queue.onIdle());
      assert.deepEqual(
        server.requests.map((r) => r.url),
        ['/a', '/a', '/b'],
      );
      assert.equal(terminalEvents(events).length, 2);
    } finally {
      await server.close();
    }
  });

  test('B-103 複数の待ち行列は独立: concurrency 1 の待ち行列 2 つで同時に 2 本', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const q1 = makeQueue({ endpoint: server.url, concurrency: 1 });
      const q2 = makeQueue({ endpoint: server.url, concurrency: 1 });
      q1.add({ name: 'one', data: bytes(3) });
      q2.add({ name: 'two', data: bytes(3) });
      await waitFor(() => server.requests.length === 2);
      assert.equal(server.active, 2);
      control.releaseAll();
      await within(Promise.all([q1.onIdle(), q2.onIdle()]));
    } finally {
      await server.close();
    }
  });
});
