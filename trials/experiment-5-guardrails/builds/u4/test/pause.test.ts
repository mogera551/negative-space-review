// ledger.md §1.7 一時停止と再開 pause() / resume()

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bytes, controlledResponder, delay, makeQueue, recordEvents, respondStatus, startServer, terminalEvents, waitFor, within } from './helpers.js';

describe('pause / resume', () => {
  test('B-77 pause 中にもう一度 pause → 何も変えない(1 回の resume で再開する)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      queue.pause();
      queue.add({ name: 'a', data: bytes(3) });
      await delay(50);
      assert.equal(server.requests.length, 0);
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-78 送信中に pause → 送信中のものは中断せずに終わる。待機中のものは始めない', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      const events = recordEvents(queue);
      const a = queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await waitFor(() => server.requests.length === 1);
      queue.pause();
      control.release(0);
      await waitFor(() => terminalEvents(events, a).length === 1);
      assert.equal(terminalEvents(events, a)[0]?.type, 'done');
      await delay(50);
      assert.equal(server.requests.length, 1, 'b は始まらない');
      queue.resume();
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
    } finally {
      await server.close();
    }
  });

  test('B-79 pause 中でないときの resume → 何も変えない(例外なし、送信は普段どおり)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      assert.doesNotThrow(() => queue.resume());
      queue.add({ name: 'a', data: bytes(3) });
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-80 resume の後、枠の数だけ始める(枠がなければ始めない)', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 2 });
      queue.pause();
      for (const name of ['a', 'b', 'c', 'd']) {
        queue.add({ name, data: bytes(3) });
      }
      queue.resume();
      await waitFor(() => server.requests.length === 2);
      await delay(50);
      assert.equal(server.requests.length, 2);
      control.releaseAll();
      await within(queue.onIdle());
      assert.equal(server.maxActive, 2);
      assert.equal(server.requests.length, 4);
    } finally {
      await server.close();
    }
  });

  test('B-81 同じ同期区間で resume → pause → 何も始まらない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      queue.add({ name: 'a', data: bytes(3) });
      queue.resume();
      queue.pause();
      await delay(60);
      assert.equal(server.requests.length, 0);
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 1);
    } finally {
      await server.close();
    }
  });
});
