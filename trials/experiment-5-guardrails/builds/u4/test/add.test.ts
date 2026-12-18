// ledger.md §1.2 追加 add({ name, data })

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { UploadFile } from '../src/types.js';
import {
  bytes,
  controlledResponder,
  delay,
  failedError,
  makeQueue,
  recordEvents,
  respondStatus,
  startServer,
  terminalEvents,
  waitFor,
  within,
  type TestServer,
} from './helpers.js';

describe('add: 入力検証', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer(respondStatus(200));
  });
  after(async () => {
    await server.close();
  });

  const queueFor = () => makeQueue({ endpoint: `${server.url}/up` });
  const addRaw = (queue: ReturnType<typeof queueFor>, file: unknown) => queue.add(file as UploadFile);

  test('B-21 引数が object でない(undefined / null / 配列 / 数値 / 文字列)→ TypeError、待ち行列は変わらない', async () => {
    const queue = queueFor();
    for (const value of [undefined, null, [], 1, 'x']) {
      assert.throws(() => addRaw(queue, value), TypeError);
    }
    await within(queue.onIdle(), 1_000, 'idle');
  });

  test('B-22 name が string でない(欠落 / null / 数値)→ TypeError', () => {
    const queue = queueFor();
    for (const name of [undefined, null, 1]) {
      assert.throws(() => addRaw(queue, { name, data: bytes(1) }), TypeError);
    }
    assert.throws(() => addRaw(queue, { data: bytes(1) }), TypeError);
  });

  test('B-23 name が空文字 → TypeError', () => {
    assert.throws(() => queueFor().add({ name: '', data: bytes(1) }), TypeError);
  });

  test('B-24 name が . / .. → TypeError', () => {
    const queue = queueFor();
    assert.throws(() => queue.add({ name: '.', data: bytes(1) }), TypeError);
    assert.throws(() => queue.add({ name: '..', data: bytes(1) }), TypeError);
  });

  test('B-108 name が符号化できない(対になっていないサロゲート)→ TypeError', () => {
    const queue = queueFor();
    assert.throws(() => queue.add({ name: '\uD800', data: bytes(1) }), TypeError);
    assert.throws(() => queue.add({ name: 'a\uDC00b', data: bytes(1) }), TypeError);
  });

  test('B-25 name の特別な文字(/ ? # % 空白 非 ASCII、%2E%2E など)→ 1 つのパス区間として符号化して送る', async () => {
    const queue = queueFor();
    const names = ['a b/c?d#e%f é', '%2E%2E', '...', 'x/../y'];
    for (const name of names) {
      queue.add({ name, data: bytes(2) });
    }
    await within(queue.onIdle());
    const urls = server.requests.slice(-names.length).map((r) => r.url).sort();
    assert.deepEqual(urls, names.map((n) => `/up/${encodeURIComponent(n)}`).sort());
    assert.ok(urls.includes('/up/a%20b%2Fc%3Fd%23e%25f%20%C3%A9'));
  });

  test('B-26 data が Buffer(Uint8Array の派生)→ 受け付けて、その中身を送る', async () => {
    const queue = queueFor();
    const events = recordEvents(queue);
    queue.add({ name: 'buf', data: Buffer.from('hello buffer') });
    await within(queue.onIdle());
    assert.equal(server.requests.at(-1)?.body.toString(), 'hello buffer');
    assert.equal(events.filter((e) => e.type === 'done').length, 1);
  });

  test('B-27 data が Uint8Array でない(ArrayBuffer / DataView / 他の TypedArray / string / Blob / null / 欠落)→ TypeError', () => {
    const queue = queueFor();
    const values: unknown[] = [
      new ArrayBuffer(4),
      new DataView(new ArrayBuffer(4)),
      new Uint16Array(2),
      new Uint8ClampedArray(2),
      new Int8Array(2),
      'text',
      new Blob(['x']),
      null,
      undefined,
    ];
    for (const data of values) {
      assert.throws(() => addRaw(queue, { name: 'x', data }), TypeError);
    }
  });
});

describe('add: data の保持', () => {
  test('B-28 add の後、送信前に data を書き換えた → コピーしないので、試行の時点の中身が送られる', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      const data = new Uint8Array([1, 2, 3]);
      queue.add({ name: 'm', data });
      data[0] = 9;
      queue.resume();
      await within(queue.onIdle());
      assert.deepEqual([...(server.requests[0]?.body ?? [])], [9, 2, 3]);
    } finally {
      await server.close();
    }
  });

  test('B-107 試行の開始時に data が切り離されている → 送らずに failed(TypeError)、再送しない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 3 });
      const events = recordEvents(queue);
      const data = new Uint8Array([1, 2, 3]);
      const id = queue.add({ name: 'd', data });
      data.buffer.transfer(); // 切り離す
      await within(queue.onIdle());
      assert.equal(server.requests.length, 0);
      assert.equal(terminalEvents(events, id).length, 1);
      assert.ok(failedError(events, id) instanceof TypeError);
    } finally {
      await server.close();
    }
  });
});

describe('add: 同名・時期・id', () => {
  test('B-29 同じ name が送信中 → 前の同名が終わるまで始めない。他の name は追い越す。終わった同名は新しいファイルとして送る', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 3 });
      const events = recordEvents(queue);
      const x1 = queue.add({ name: 'x', data: new Uint8Array([1]) });
      const x2 = queue.add({ name: 'x', data: new Uint8Array([2]) });
      const y = queue.add({ name: 'y', data: new Uint8Array([3]) });
      await waitFor(() => server.requests.length === 2, 5_000, 'x1 and y');
      await delay(50);
      assert.deepEqual(
        server.requests.map((r) => [r.url, r.body[0]]),
        [
          ['/x', 1],
          ['/y', 3],
        ],
        'x2 は x1 が終わるまで始まらない',
      );
      control.release(0);
      await waitFor(() => server.requests.length === 3, 5_000, 'x2');
      assert.deepEqual([server.requests[2]?.url, server.requests[2]?.body[0]], ['/x', 2]);
      control.releaseAll();
      await within(queue.onIdle());
      const doneOrder = terminalEvents(events).map((e) => [e.type, e.id] as const);
      assert.equal(doneOrder.length, 3);
      assert.ok(doneOrder.every(([type]) => type === 'done'));
      assert.deepEqual(new Set(doneOrder.map(([, id]) => id)), new Set([x1, x2, y]));
      assert.ok(
        doneOrder.findIndex(([, id]) => id === x1) < doneOrder.findIndex(([, id]) => id === x2),
        '同名は追加順に終わる',
      );
      // 完了済みと同名 → 新しいファイル
      const x3 = queue.add({ name: 'x', data: new Uint8Array([4]) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 4);
      assert.equal(terminalEvents(events, x3)[0]?.type, 'done');
    } finally {
      await server.close();
    }
  });

  test('B-30 pause 中の add → 待ち行列に入るだけで、resume まで送らない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      queue.pause();
      queue.add({ name: 'p', data: bytes(4) });
      await delay(50);
      assert.equal(server.requests.length, 0);
      queue.resume();
      await within(queue.onIdle());
      assert.equal(server.requests.length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-31 idle になった後の add → 受け付けて送る。新しい onIdle() で待てる', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      queue.add({ name: 'first', data: bytes(4) });
      const firstIdle = queue.onIdle();
      await within(firstIdle);
      const second = queue.add({ name: 'second', data: bytes(4) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(terminalEvents(events, second)[0]?.type, 'done');
    } finally {
      await server.close();
    }
  });

  test('B-32(到達不能)id は重ならない: 1000 件の id がすべて異なる UUID', () => {
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });
    queue.pause();
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      ids.add(queue.add({ name: `n${i}`, data: bytes(1) }));
    }
    assert.equal(ids.size, 1000);
    for (const id of ids) {
      assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  test('B-33 add の中では送信を始めず通知もしない。add の直後に on() を登録しても取りこぼさない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const id = queue.add({ name: 'late-listener', data: bytes(10) });
      const events = recordEvents(queue); // add の後に登録
      assert.equal(events.length, 0);
      await within(queue.onIdle());
      assert.deepEqual(
        events.map((e) => e.type),
        ['progress', 'done'],
      );
      assert.equal(terminalEvents(events, id).length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-100 同じ data オブジェクトを 2 回 add → 別々のファイル(id 2 つ、要求 2 つ)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const data = bytes(8);
      const a = queue.add({ name: 'a', data });
      const b = queue.add({ name: 'b', data });
      assert.notEqual(a, b);
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(terminalEvents(events).length, 2);
    } finally {
      await server.close();
    }
  });
});
