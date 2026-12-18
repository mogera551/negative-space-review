// ledger.md §1.4 1 回の送信(試行)

import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, test } from 'node:test';
import { classifyStatus } from '../src/policy.js';
import { defaultRequest, type RequestFn } from '../src/transport.js';
import { buildTargetUrl } from '../src/validate.js';
import {
  bytes,
  closedPort,
  delay,
  failedError,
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

/** status を返すサーバに 1 件送り、要求の数と結果を返す。 */
async function runWithStatuses(statuses: number[], retries: number) {
  const server = await startServer(respondSequence(statuses));
  try {
    const queue = makeQueue({ endpoint: server.url, retries });
    const events = recordEvents(queue);
    const id = queue.add({ name: 'f', data: bytes(10) });
    await within(queue.onIdle());
    return { attempts: server.requests.length, terminal: terminalEvents(events, id), events, id, server };
  } finally {
    await server.close();
  }
}

describe('URL と要求の送出', () => {
  test('B-40(到達不能)組み立てた URL は必ず符号化した name で終わる', () => {
    const bases = ['http://h', 'http://h/', 'http://h/up//', 'https://h/a/b?x=1'].map((s) => new URL(s));
    const names = ['a', '...', '%2e%2e', '%2E%2E', 'a/../b', ' ', '?', '#', 'é', '..a', '.a'];
    for (const base of bases) {
      for (const name of names) {
        const encoded = encodeURIComponent(name);
        const url = buildTargetUrl(base, encoded);
        assert.ok(url.pathname.endsWith(`/${encoded}`), `${base.href} + ${name}`);
        assert.equal(url.search, base.search);
      }
    }
  });

  test('B-41 送出時に同期的な例外 → 再送せず failed(投げられた Error)', async () => {
    let calls = 0;
    const thrown = new Error('bad header');
    const request: RequestFn = () => {
      calls += 1;
      throw thrown;
    };
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/', retries: 3 }, { request });
    const events = recordEvents(queue);
    const id = queue.add({ name: 'x', data: bytes(3) });
    await within(queue.onIdle());
    assert.equal(calls, 1);
    assert.equal(failedError(events, id), thrown);
  });

  test('B-116 送出時に Error でない値が投げられた → Error に包む(cause に元の値)', async () => {
    const request: RequestFn = () => {
      throw 'boom'; // eslint-disable-line no-throw-literal
    };
    const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' }, { request });
    const events = recordEvents(queue);
    const id = queue.add({ name: 'x', data: bytes(3) });
    await within(queue.onIdle());
    const error = failedError(events, id);
    assert.ok(error instanceof Error);
    assert.equal(error.cause, 'boom');
  });

  test('B-111 http: は node:http、https: は node:https で送る(https では TLS の握手が始まる)', async () => {
    const firstBytes: number[] = [];
    const tcp = net.createServer((socket) => {
      socket.once('data', (data) => {
        firstBytes.push(data[0] ?? -1);
        socket.destroy();
      });
    });
    await new Promise<void>((resolve) => tcp.listen(0, '127.0.0.1', resolve));
    const port = (tcp.address() as AddressInfo).port;
    try {
      const queue = makeQueue({ endpoint: `https://127.0.0.1:${port}/up`, retries: 1 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'tls', data: bytes(3) });
      await within(queue.onIdle());
      assert.deepEqual(firstBytes, [0x16, 0x16], 'TLS の handshake レコード(0x16)。送り直しで 2 回');
      assert.ok(failedError(events, id) instanceof Error);
    } finally {
      tcp.close();
    }
    // http: では平文の HTTP
    const req = defaultRequest(new URL('http://127.0.0.1:9/x'), { method: 'PUT' });
    req.on('error', () => {});
    assert.equal(req.protocol, 'http:');
    req.destroy();
  });
});

describe('ネットワークの誤り(再送の対象)', () => {
  test('B-42 接続拒否 → 再送し、上限で failed(ECONNREFUSED)', async () => {
    const port = await closedPort();
    let calls = 0;
    const request: RequestFn = (url, options) => {
      calls += 1;
      return defaultRequest(url, options);
    };
    const queue = makeQueue({ endpoint: `http://127.0.0.1:${port}/`, retries: 2 }, { request });
    const events = recordEvents(queue);
    const id = queue.add({ name: 'x', data: bytes(3) });
    await within(queue.onIdle());
    assert.equal(calls, 3);
    assert.equal((failedError(events, id) as NodeJS.ErrnoException).code, 'ECONNREFUSED');
  });

  test('B-42 名前解決の失敗(.invalid)→ failed(ENOTFOUND)', async () => {
    const queue = makeQueue({ endpoint: 'http://nonexistent.invalid/', retries: 0 });
    const events = recordEvents(queue);
    const id = queue.add({ name: 'x', data: bytes(3) });
    await within(queue.onIdle(), 20_000);
    assert.equal((failedError(events, id) as NodeJS.ErrnoException).code, 'ENOTFOUND');
  });

  test('B-43 / B-114 本文の途中で切断 → 失敗は 1 回だけ扱い、送り直して成功', async () => {
    const server = await startServer(async ({ req, res, readBody, index }) => {
      if (index === 0) {
        req.once('data', () => req.socket.destroy());
        return;
      }
      await readBody();
      res.writeHead(200);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { chunkSize: 16 * 1024 });
      const events = recordEvents(queue);
      const data = bytes(4 * 1024 * 1024);
      const id = queue.add({ name: 'big', data });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(server.requests[1]?.body.length, data.length);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server.close();
    }
  });

  test('B-46 応答なしに接続が閉じる → 再送の対象', async () => {
    const server = await startServer(async ({ req, readBody }) => {
      await readBody();
      req.socket.destroy();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      const error = failedError(events, id) as NodeJS.ErrnoException;
      assert.ok(error instanceof Error);
      assert.notEqual(error.name, 'HttpError');
    } finally {
      await server.close();
    }
  });
});

describe('タイムアウト', () => {
  test('B-44 本文の書き込みが進まない(サーバが受け取らない)→ TimeoutError で失敗', async () => {
    const server = await startServer(({ req }) => {
      req.pause();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 0 }, { timeoutMs: 300 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'stall', data: bytes(32 * 1024 * 1024) });
      await within(queue.onIdle());
      assert.equal(failedError(events, id).name, 'TimeoutError');
      const progress = progressOf(events, id);
      assert.ok((progress.at(-1)?.sent ?? 0) < 32 * 1024 * 1024);
    } finally {
      await server.close();
    }
  });

  test('B-44 成り立つ側: 書き込みが進む限り、全体がタイムアウトより長くても切らない', async () => {
    // 前半 1.5 MB は 1 塊ごとに 40ms 止まって読む(書き込みの間隔はタイムアウトより短い)。
    // 後半は止まらずに読む(本文を書き終えた後、応答までの待ちをタイムアウトより短くするため)。
    const server = await startServer(async ({ req, res }) => {
      let received = 0;
      req.on('data', (chunk: Buffer) => {
        received += chunk.length;
        if (received < 1.5 * 1024 * 1024) {
          req.pause();
          setTimeout(() => req.resume(), 40);
        }
      });
      req.on('end', () => {
        res.writeHead(200);
        res.end();
      });
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 0 }, { timeoutMs: 250, chunkSize: 16 * 1024 });
      const events = recordEvents(queue);
      const started = Date.now();
      const id = queue.add({ name: 'slow', data: bytes(4 * 1024 * 1024) });
      await within(queue.onIdle(), 30_000);
      assert.equal(terminalEvents(events, id)[0]?.type, 'done');
      assert.ok(Date.now() - started > 250, `全体の時間がタイムアウトより長い: ${Date.now() - started}ms`);
    } finally {
      await server.close();
    }
  });

  test('B-45 応答が返らない → TimeoutError で失敗し、送り直す', async () => {
    const server = await startServer(async ({ readBody }) => {
      await readBody(); // 応答しない
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 }, { timeoutMs: 150 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(failedError(events, id).name, 'TimeoutError');
      assert.equal(terminalEvents(events, id).length, 1);
    } finally {
      await server.close();
    }
  });

  test('B-120(到達不能)結果が決まった後にタイムアウトは起きない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url }, { timeoutMs: 60 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      await delay(200);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server.close();
    }
  });
});

describe('状態コード', () => {
  test('B-47 2xx(200 / 201 / 204)→ 成功', async () => {
    for (const status of [200, 201, 204]) {
      const r = await runWithStatuses([status], 3);
      assert.equal(r.attempts, 1);
      assert.deepEqual(
        r.terminal.map((e) => e.type),
        ['done'],
        String(status),
      );
    }
  });

  test('B-47 3xx(301 / 307 / 308)→ リダイレクトを追わず、再送せず failed', async () => {
    for (const status of [301, 307, 308]) {
      const r = await runWithStatuses([status], 3);
      assert.equal(r.attempts, 1, String(status));
      const error = failedError(r.events, r.id) as Error & { status?: number };
      assert.equal(error.status, status);
    }
  });

  test('B-48 408 / 429 → 再送する', async () => {
    for (const status of [408, 429]) {
      const failing = await runWithStatuses([status], 1);
      assert.equal(failing.attempts, 2, String(status));
      assert.equal((failedError(failing.events, failing.id) as Error & { status?: number }).status, status);
      const recovering = await runWithStatuses([status, 200], 1);
      assert.equal(recovering.terminal[0]?.type, 'done');
    }
  });

  test('B-49 408・429 以外の 4xx(400 / 403 / 404)→ 再送せず failed', async () => {
    for (const status of [400, 403, 404]) {
      const r = await runWithStatuses([status], 3);
      assert.equal(r.attempts, 1, String(status));
      assert.equal(r.terminal[0]?.type, 'failed');
    }
  });

  test('B-50 5xx(500 / 502 / 503)→ 再送する', async () => {
    for (const status of [500, 502, 503]) {
      const r = await runWithStatuses([status, 200], 1);
      assert.equal(r.attempts, 2, String(status));
      assert.equal(r.terminal[0]?.type, 'done');
    }
  });

  test('B-51 規格外の状態コード(600 / 999)→ 再送せず failed', async () => {
    for (const status of [600, 999]) {
      const r = await runWithStatuses([status], 3);
      assert.equal(r.attempts, 1, String(status));
      assert.equal((failedError(r.events, r.id) as Error & { status?: number }).status, status);
    }
  });

  test('B-121(到達不能)/ B-112(到達不能)状態コードの判定は 100〜999 のどれにも結果を返し、実際の応答は必ず数値の status を持つ', async () => {
    for (let status = 100; status <= 999; status += 1) {
      assert.ok(['success', 'retry', 'fail'].includes(classifyStatus(status)));
    }
    const r = await runWithStatuses([418], 0);
    assert.equal(typeof (failedError(r.events, r.id) as Error & { status?: number }).status, 'number');
  });

  test('B-52 2xx の後、応答本文の読み捨て中に切断 → 成功のまま', async () => {
    const server = await startServer(async ({ res, readBody }) => {
      await readBody();
      res.writeHead(200, { 'content-length': '1000' });
      res.write('partial');
      setTimeout(() => res.socket?.destroy(), 20);
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 2 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'x', data: bytes(3) });
      await within(queue.onIdle());
      await delay(80);
      assert.equal(server.requests.length, 1);
      assert.deepEqual(
        terminalEvents(events, id).map((e) => e.type),
        ['done'],
      );
    } finally {
      await server.close();
    }
  });

  test('B-53 要求の形式: Content-Length と Content-Type を付け、chunked にしない。411 / 415 は再送せず failed', async () => {
    const ok = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: ok.url });
      queue.add({ name: 'h', data: bytes(1234) });
      await within(queue.onIdle());
      const headers = ok.requests[0]?.headers;
      assert.equal(ok.requests[0]?.method, 'PUT');
      assert.equal(headers?.['content-length'], '1234');
      assert.equal(headers?.['content-type'], 'application/octet-stream');
      assert.equal(headers?.['transfer-encoding'], undefined);
    } finally {
      await ok.close();
    }
    for (const status of [411, 415]) {
      const r = await runWithStatuses([status], 3);
      assert.equal(r.attempts, 1, String(status));
      assert.equal(r.terminal[0]?.type, 'failed');
    }
  });
});

describe('本文の書き込みと応答の順序', () => {
  test('B-113 本文を書き終える前に応答が届いた → 状態コードで結果を決め、残りの本文は送らずに要求を閉じる', async () => {
    const total = 16 * 1024 * 1024;
    const server = await startServer(({ req, res }) => {
      req.pause();
      res.writeHead(201);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 0 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'early', data: bytes(total) });
      await within(queue.onIdle());
      assert.equal(terminalEvents(events, id)[0]?.type, 'done');
      const progress = progressOf(events, id);
      assert.ok((progress.at(-1)?.sent ?? 0) < total, 'sent === total は出ない');
      await waitFor(() => server.requests[0]?.closed === true, 5_000, 'request closed');
    } finally {
      await server.close();
    }
  });

  test('B-113 否定側: 本文を書き終えた後に応答 → 要求を閉じず、接続を再利用する', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      queue.add({ name: 'a', data: bytes(100) });
      await within(queue.onIdle());
      await delay(20); // 応答本文を読み捨てて、接続が空くのを待つ
      queue.add({ name: 'b', data: bytes(100) });
      await within(queue.onIdle());
      assert.equal(server.requests.length, 2);
      assert.equal(server.requests[0]?.remotePort, server.requests[1]?.remotePort, '同じ接続');
    } finally {
      await server.close();
    }
  });

  test('B-123 書く残りがある間は 64 KiB ずつ書き、残りがなくなったら本文を閉じる', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const total = 64 * 1024 * 2 + 1;
      const id = queue.add({ name: 'c', data: bytes(total) });
      await within(queue.onIdle());
      assert.deepEqual(progressOf(events, id), [
        { sent: 65536, total },
        { sent: 131072, total },
        { sent: total, total },
      ]);
      assert.equal(server.requests[0]?.body.length, total);
      assert.equal(server.requests[0]?.complete, true);
    } finally {
      await server.close();
    }
  });
});

// 型だけの確認: RequestFn が http.request と同じ形であること
const _typeCheck: RequestFn = (url, options) => http.request(url, options);
void _typeCheck;
