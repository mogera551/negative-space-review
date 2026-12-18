import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createEventStream } from '../src/index.js';
import {
  closedPortUrl,
  delay,
  ofType,
  open,
  record,
  runFixture,
  sseHead,
  startRawServer,
  startServer,
  waitFor,
} from './helpers.js';

/** テストの間だけ fetch を差し替える */
function stubFetch(t: TestContext, impl: typeof fetch): void {
  const saved = globalThis.fetch;
  globalThis.fetch = impl;
  t.after(() => {
    globalThis.fetch = saved;
  });
}

// 1.2 接続

test('B-14a ネットワークの失敗(接続の拒否)は error(network、willRetry)のあと再接続する', async (t) => {
  const url = await closedPortUrl();
  const { stream, log } = open(t, url, { retryMs: 10 });
  const errors = await waitFor(() => (ofType(log, 'error').length >= 2 ? ofType(log, 'error') : false), 'two errors');
  for (const e of errors) {
    assert.equal(e.err.name, 'EventStreamError');
    assert.equal(e.err.kind, 'network');
    assert.equal(e.err.willRetry, true);
    assert.equal(e.err.status, undefined);
    assert.ok(e.err.cause !== undefined);
    assert.equal(e.state, 'connecting');
  }
  assert.equal(stream.readyState, 'connecting');
});

test('B-14b リダイレクトの回数の超過は error(network)のあと再接続する', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(302, { location: '/loop' });
    res.end();
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  const errors = await waitFor(() => (ofType(log, 'error').length >= 2 ? ofType(log, 'error') : false), 'two errors');
  assert.equal(errors[0]?.err.kind, 'network');
  assert.equal(errors[0]?.err.willRetry, true);
});

test('B-14c 応答待ちの間の close() は fetch を中止し、error を出さない', async (t) => {
  const server = await startServer(t, () => {
    // 応答しない
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => server.requests.length === 1, 'request');
  stream.close();
  await delay(100);
  assert.deepEqual(log.map((e) => e.type), ['close']);
  assert.equal(server.requests.length, 1);
});

test('B-15 応答のヘッダーを待つ時間に上限はない(遅い応答でも error を出さずに待つ)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    setTimeout(() => sseHead(res), 400);
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await delay(300);
  assert.equal(stream.readyState, 'connecting');
  assert.deepEqual(log, []);
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
});

function statusServer(t: TestContext, status: number, contentType = 'text/event-stream') {
  return startServer(t, (_req, res) => {
    res.writeHead(status, { 'content-type': contentType });
    res.end();
  });
}

async function expectClosedByStatus(t: TestContext, status: number): Promise<void> {
  const server = await statusServer(t, status);
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'close').length === 1, `close on ${status}`);
  assert.deepEqual(log.map((e) => e.type), ['error', 'close']);
  const error = ofType(log, 'error')[0];
  assert.equal(error?.err.kind, 'http');
  assert.equal(error?.err.status, status);
  assert.equal(error?.err.willRetry, false);
  assert.equal(error?.state, 'closed');
  assert.equal(stream.readyState, 'closed');
  await delay(50);
  assert.equal(server.requests.length, 1, `no reconnect on ${status}`);
}

async function expectRetryByStatus(t: TestContext, status: number, contentType?: string): Promise<void> {
  const server = await statusServer(t, status, contentType);
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => server.requests.length >= 3, `retry on ${status}`);
  const errors = ofType(log, 'error');
  assert.ok(errors.length >= 2);
  assert.equal(errors[0]?.err.kind, 'http');
  assert.equal(errors[0]?.err.status, status);
  assert.equal(errors[0]?.err.willRetry, true);
  assert.equal(ofType(log, 'close').length, 0);
  assert.notEqual(stream.readyState, 'closed');
}

test('B-16 成り立つ側: 200 は受け入れて open にする', async (t) => {
  const server = await statusServer(t, 200);
  const { log } = open(t, server.url, { retryMs: 1000 });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
});

test('B-16a 200 と 204 以外の 2xx(201、206)は閉じる', async (t) => {
  await expectClosedByStatus(t, 201);
  await expectClosedByStatus(t, 206);
});

test('B-16b 204 は閉じる', async (t) => {
  await expectClosedByStatus(t, 204);
});

test('B-16c fetch が追わなかった 3xx(Location のない 302、304)は閉じる', async (t) => {
  await expectClosedByStatus(t, 302);
  await expectClosedByStatus(t, 304);
});

test('B-16d 401、403、404 は閉じる', async (t) => {
  await expectClosedByStatus(t, 401);
  await expectClosedByStatus(t, 403);
  await expectClosedByStatus(t, 404);
});

test('B-16d 408 と 429 は再接続する', async (t) => {
  await expectRetryByStatus(t, 408);
  await expectRetryByStatus(t, 429);
});

test('B-16e 500、502、503 は再接続する', async (t) => {
  await expectRetryByStatus(t, 500);
  await expectRetryByStatus(t, 502);
  await expectRetryByStatus(t, 503);
});

test('B-85 200〜599 の外のステータス(600)は閉じる', async (t) => {
  const raw = await startRawServer(t, 'HTTP/1.1 600 Weird\r\nContent-Type: text/event-stream\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
  const { log } = open(t, raw.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'close').length === 1, 'close');
  const error = ofType(log, 'error')[0];
  assert.equal(error?.err.kind, 'http');
  assert.equal(error?.err.status, 600);
  assert.equal(error?.err.willRetry, false);
  await delay(50);
  assert.equal(raw.count(), 1);
});

test('B-86 ステータスを先に調べる: 503 の text/html は再接続する', async (t) => {
  await expectRetryByStatus(t, 503, 'text/html');
});

async function expectContentTypeClose(t: TestContext, contentType: string | undefined): Promise<void> {
  const server = await startServer(t, (_req, res) => {
    if (contentType === undefined) {
      res.writeHead(200);
    } else {
      res.writeHead(200, { 'content-type': contentType });
    }
    res.end('data: x\n\n');
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'close').length === 1, `close on ${String(contentType)}`);
  assert.deepEqual(log.map((e) => e.type), ['error', 'close']);
  const error = ofType(log, 'error')[0];
  assert.equal(error?.err.kind, 'content-type');
  assert.equal(error?.err.status, 200);
  assert.equal(error?.err.willRetry, false);
  await delay(50);
  assert.equal(server.requests.length, 1);
}

test('B-17a Content-Type がなければ閉じる', async (t) => {
  await expectContentTypeClose(t, undefined);
});

test('B-17b 別の MIME 型は閉じる', async (t) => {
  await expectContentTypeClose(t, 'text/plain');
  await expectContentTypeClose(t, 'application/json');
  await expectContentTypeClose(t, 'text/event-streams');
});

test('B-17c パラメーター付きの text/event-stream を受け入れる', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    res.write('data: ok\n\n');
  });
  const { log } = open(t, server.url);
  const message = await waitFor(() => ofType(log, 'message')[0], 'message');
  assert.equal(message.ev.data, 'ok');
});

test('B-17d 大文字小文字の違う Content-Type を受け入れる', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(200, { 'content-type': ' Text/Event-Stream ;foo=bar' });
    res.write('data: ok\n\n');
  });
  const { log } = open(t, server.url);
  await waitFor(() => ofType(log, 'message')[0], 'message');
});

test('B-18 受け入れた 200 の応答の body は null でない(空の本文でも開いてから end になる)', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end();
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length >= 2, 'reopened');
  assert.equal(ofType(log, 'error')[0]?.err.kind, 'end');
});

test('B-18 到達不能の検査: body が null の 200 は InvariantError(子プロセスで確認)', async () => {
  const result = (await runFixture('invariant', ['null-body'])) as { name: string; message: string };
  assert.equal(result.name, 'InvariantError');
  assert.match(result.message, /B-18/);
});

test('B-19 受け入れない応答の本文を捨てる。cancel の失敗は捨てる', async (t) => {
  let cancelled = 0;
  stubFetch(t, async () => {
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled += 1;
        throw new Error('cancel failed');
      },
    });
    return new Response(body, { status: 503, headers: { 'content-type': 'text/html' } });
  });
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown): void => {
    rejections.push(reason);
  };
  process.on('unhandledRejection', onRejection);
  t.after(() => process.off('unhandledRejection', onRejection));
  const { log } = open(t, 'http://stub.invalid/', { retryMs: 10 });
  await waitFor(() => ofType(log, 'error').length >= 2, 'retried');
  await delay(20);
  assert.ok(cancelled >= 2);
  assert.deepEqual(rejections, []);
});

test('B-19 本文のない応答(204)は捨てるものがない', async (t) => {
  stubFetch(t, async () => new Response(null, { status: 204 }));
  const { log } = open(t, 'http://stub.invalid/', { retryMs: 10 });
  await waitFor(() => ofType(log, 'close').length === 1, 'close');
  assert.equal(ofType(log, 'error')[0]?.err.status, 204);
});

test('B-20 close() が fetch の解決に間に合わなかった応答は、本文を捨てて何も出さない', async (t) => {
  let release: (() => void) | undefined;
  let cancelled = false;
  stubFetch(t, () =>
    new Promise<Response>((resolve) => {
      // signal を無視して、close() の後に解決する
      release = () => {
        const body = new ReadableStream<Uint8Array>({
          cancel() {
            cancelled = true;
          },
        });
        resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
      };
    }),
  );
  const { stream, log } = open(t, 'http://stub.invalid/', { retryMs: 10 });
  stream.close();
  await waitFor(() => release, 'fetch called');
  release?.();
  await delay(30);
  assert.equal(cancelled, true);
  assert.deepEqual(log.map((e) => e.type), ['close']);
  assert.equal(stream.readyState, 'closed');
});

// 1.3 開通

test('B-21 再接続でも応答を受け入れるたびに open を出す', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index < 2) res.end(`data: ${index}\n\n`);
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length >= 3, 'three opens');
  const opens = ofType(log, 'open');
  assert.ok(opens.every((o) => o.state === 'open'));
  assert.deepEqual(
    log.slice(0, 6).map((e) => e.type),
    ['open', 'message', 'error', 'open', 'message', 'error'],
  );
});

test('B-22 open のリスナーの中で close() したら本文を読まない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: should not arrive\n\n');
  });
  const stream = createEventStream(server.url, { retryMs: 10 });
  t.after(() => stream.close());
  stream.on('open', () => stream.close());
  const log = record(stream);
  await waitFor(() => ofType(log, 'close').length === 1, 'close');
  await delay(50);
  assert.deepEqual(log.map((e) => e.type), ['close']);
  assert.equal(server.requests.length, 1);
});
