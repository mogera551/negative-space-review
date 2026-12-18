// ledger.md §1.1 生成 createUploadQueue(options)

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createUploadQueue } from '../src/index.js';
import type { UploadQueueOptions } from '../src/types.js';
import { bytes, controlledResponder, makeQueue, recordEvents, respondStatus, startServer, terminalEvents, waitFor, within, type TestServer } from './helpers.js';

const ok = 'http://127.0.0.1:9/up';
const create = (options: unknown) => createUploadQueue(options as UploadQueueOptions);

describe('生成: options と endpoint', () => {
  test('B-01 options が object でない(undefined / null / 配列 / 数値 / 文字列)→ TypeError', () => {
    for (const value of [undefined, null, [], 1, 'x', true]) {
      assert.throws(() => create(value), TypeError, `value=${String(value)}`);
    }
  });

  test('B-01 成り立つ側: object なら生成できる', () => {
    assert.doesNotThrow(() => create({ endpoint: ok }));
  });

  test('B-02 endpoint が string でない(欠落 / null / 数値 / URL オブジェクト)→ TypeError', () => {
    for (const endpoint of [undefined, null, 1, new URL(ok)]) {
      assert.throws(() => create({ endpoint }), TypeError);
    }
    assert.throws(() => create({}), TypeError);
  });

  test('B-03 endpoint が絶対 URL として読めない(空文字 / 相対パス / 不正な文字列)→ TypeError', () => {
    for (const endpoint of ['', 'relative/path', '/abs/path', 'http://', 'not a url']) {
      assert.throws(() => create({ endpoint }), TypeError, endpoint);
    }
  });

  test('B-04 スキームが http: / https: 以外(file: / ftp: / data: / ws:)→ TypeError', () => {
    for (const endpoint of ['file:///tmp/x', 'ftp://h/x', 'data:text/plain,x', 'ws://h/x']) {
      assert.throws(() => create({ endpoint }), TypeError, endpoint);
    }
    assert.doesNotThrow(() => create({ endpoint: 'https://example.invalid/up' }));
  });

  test('B-07 fragment がある(#frag / 空の #)→ TypeError', () => {
    for (const endpoint of [`${ok}#frag`, `${ok}#`, `${ok}?q=1#x`]) {
      assert.throws(() => create({ endpoint }), TypeError, endpoint);
    }
  });
});

describe('生成: endpoint の末尾と query(送信先 URL で確かめる)', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer(respondStatus(200));
  });
  after(async () => {
    await server.close();
  });

  const sendOne = async (endpoint: string, name: string): Promise<string> => {
    const before = server.requests.length;
    const queue = makeQueue({ endpoint });
    queue.add({ name, data: bytes(3) });
    await within(queue.onIdle());
    const request = server.requests[before];
    assert.ok(request);
    return request.url;
  };

  test('B-05 パス末尾の / が 1 個・複数 → 取り除いて 1 つの / で連結する', async () => {
    assert.equal(await sendOne(`${server.url}/up/`, 'a.txt'), '/up/a.txt');
    assert.equal(await sendOne(`${server.url}/up///`, 'a.txt'), '/up/a.txt');
  });

  test('B-05 成り立つ側: 末尾に / がない・パスが空でもそのまま連結する', async () => {
    assert.equal(await sendOne(`${server.url}/up`, 'a.txt'), '/up/a.txt');
    assert.equal(await sendOne(server.url, 'a.txt'), '/a.txt');
    assert.equal(await sendOne(`${server.url}/`, 'a.txt'), '/a.txt');
  });

  test('B-06 query がある → query を保持し、パスにだけ name を足す', async () => {
    assert.equal(await sendOne(`${server.url}/up?sig=abc&x=1`, 'a.txt'), '/up/a.txt?sig=abc&x=1');
    assert.equal(await sendOne(`${server.url}/up/?sig=abc`, 'b'), '/up/b?sig=abc');
  });
});

describe('生成: concurrency', () => {
  test('B-08 concurrency が省略・undefined → 2 本まで同時に送る', async () => {
    for (const options of [{}, { concurrency: undefined }]) {
      const control = controlledResponder();
      const server = await startServer(control.responder);
      try {
        const queue = makeQueue({ endpoint: server.url, ...options });
        const events = recordEvents(queue);
        for (let i = 0; i < 4; i += 1) {
          queue.add({ name: `f${i}`, data: bytes(10) });
        }
        await waitFor(() => server.requests.length === 2, 5_000, 'two requests');
        await new Promise((r) => setTimeout(r, 50));
        assert.equal(server.requests.length, 2, '3 本目は始まらない');
        control.releaseAll();
        await within(queue.onIdle());
        assert.equal(server.maxActive, 2);
        assert.equal(terminalEvents(events).length, 4);
      } finally {
        await server.close();
      }
    }
  });

  test('B-09 concurrency が null → TypeError', () => {
    assert.throws(() => create({ endpoint: ok, concurrency: null }), TypeError);
  });

  test('B-10 concurrency が number 以外(string / boolean / bigint / object)→ TypeError', () => {
    for (const concurrency of ['2', true, 2n, {}]) {
      assert.throws(() => create({ endpoint: ok, concurrency }), TypeError);
    }
  });

  test('B-11 concurrency が小数 / NaN → RangeError', () => {
    for (const concurrency of [1.5, NaN]) {
      assert.throws(() => create({ endpoint: ok, concurrency }), RangeError);
    }
  });

  test('B-12 concurrency が 0 / 負 → RangeError', () => {
    for (const concurrency of [0, -1]) {
      assert.throws(() => create({ endpoint: ok, concurrency }), RangeError);
    }
  });

  test('B-13 concurrency が Infinity / -Infinity → RangeError', () => {
    for (const concurrency of [Infinity, -Infinity]) {
      assert.throws(() => create({ endpoint: ok, concurrency }), RangeError);
    }
  });

  test('B-105 concurrency が安全な整数の範囲を超える → RangeError(上限ちょうどは受け付ける)', () => {
    assert.throws(() => create({ endpoint: ok, concurrency: 2 ** 53 }), RangeError);
    assert.doesNotThrow(() => create({ endpoint: ok, concurrency: Number.MAX_SAFE_INTEGER }));
    assert.doesNotThrow(() => create({ endpoint: ok, concurrency: 1 }));
  });
});

describe('生成: retries', () => {
  const countAttempts = async (options: Partial<UploadQueueOptions>): Promise<{ attempts: number; failed: number }> => {
    const server = await startServer(respondStatus(500));
    try {
      const queue = makeQueue({ endpoint: server.url, ...options });
      const events = recordEvents(queue);
      queue.add({ name: 'a', data: bytes(5) });
      await within(queue.onIdle());
      return { attempts: server.requests.length, failed: events.filter((e) => e.type === 'failed').length };
    } finally {
      await server.close();
    }
  };

  test('B-14 retries が省略・undefined → 3 回まで送り直す(試行は 4 回)', async () => {
    assert.deepEqual(await countAttempts({}), { attempts: 4, failed: 1 });
    assert.deepEqual(await countAttempts({ retries: undefined }), { attempts: 4, failed: 1 });
  });

  test('B-15 retries が null → TypeError', () => {
    assert.throws(() => create({ endpoint: ok, retries: null }), TypeError);
  });

  test('B-16 retries が number 以外 → TypeError', () => {
    for (const retries of ['3', false, 3n, []]) {
      assert.throws(() => create({ endpoint: ok, retries }), TypeError);
    }
  });

  test('B-17 retries が小数 / NaN → RangeError', () => {
    for (const retries of [0.5, NaN]) {
      assert.throws(() => create({ endpoint: ok, retries }), RangeError);
    }
  });

  test('B-18 retries が 0 → 受け付け、送り直さない(試行は 1 回)', async () => {
    assert.deepEqual(await countAttempts({ retries: 0 }), { attempts: 1, failed: 1 });
  });

  test('B-19 retries が負 → RangeError', () => {
    assert.throws(() => create({ endpoint: ok, retries: -1 }), RangeError);
  });

  test('B-20 retries が Infinity / -Infinity → RangeError', () => {
    for (const retries of [Infinity, -Infinity]) {
      assert.throws(() => create({ endpoint: ok, retries }), RangeError);
    }
  });

  test('B-106 retries が安全な整数の範囲を超える → RangeError', () => {
    assert.throws(() => create({ endpoint: ok, retries: 2 ** 53 }), RangeError);
    assert.doesNotThrow(() => create({ endpoint: ok, retries: Number.MAX_SAFE_INTEGER }));
  });
});
