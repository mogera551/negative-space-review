import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createEventStream } from '../src/index.js';
import { delay, ofType, open, record, sseHead, startServer, waitFor } from './helpers.js';

function stubFetch(t: TestContext, impl: typeof fetch): void {
  const saved = globalThis.fetch;
  globalThis.fetch = impl;
  t.after(() => {
    globalThis.fetch = saved;
  });
}

function watchUnhandled(t: TestContext): unknown[] {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown): void => {
    rejections.push(reason);
  };
  process.on('unhandledRejection', onRejection);
  t.after(() => process.off('unhandledRejection', onRejection));
  return rejections;
}

// 1.9 終了

test('B-73 接続中(応答待ち)の close(): fetch を中止して closed、close を同期に出す', async (t) => {
  const server = await startServer(t, () => {
    // 応答しない
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => server.requests.length === 1, 'request');
  assert.equal(stream.readyState, 'connecting');
  stream.close();
  assert.equal(stream.readyState, 'closed');
  assert.deepEqual(log.map((e) => [e.type, e.state]), [['close', 'closed']]);
  await delay(80);
  assert.equal(server.requests.length, 1);
  assert.deepEqual(log.map((e) => e.type), ['close']);
});

test('B-74 受信中の close(): 読み取りを止めて closed', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
    setTimeout(() => res.write('data: 2\n\n'), 100);
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  stream.close();
  assert.equal(stream.readyState, 'closed');
  await delay(200);
  assert.deepEqual(log.map((e) => e.type), ['open', 'message', 'close']);
  assert.equal(server.requests.length, 1);
});

test('B-75 再接続待ちの close(): タイマーを止めて closed', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.end();
  });
  const { stream, log } = open(t, server.url, { retryMs: 150 });
  await waitFor(() => ofType(log, 'error').length === 1, 'waiting');
  assert.equal(stream.readyState, 'connecting');
  stream.close();
  assert.equal(stream.readyState, 'closed');
  await delay(300);
  assert.equal(server.requests.length, 1);
  assert.deepEqual(log.map((e) => e.type), ['open', 'error', 'close']);
});

test('B-76 close() を 2 回呼んでも何もしない。close は 1 回だけ', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const { stream, log } = open(t, server.url);
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  stream.close();
  stream.close();
  assert.doesNotThrow(() => stream.close());
  assert.equal(ofType(log, 'close').length, 1);
});

test('B-76 失敗で閉じた後の close() も何もしない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(404);
    res.end();
  });
  const { stream, log } = open(t, server.url);
  await waitFor(() => ofType(log, 'close').length === 1, 'closed by 404');
  stream.close();
  assert.equal(ofType(log, 'close').length, 1);
});

test('B-77 close() の後に signal を中止しても何もしない', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const controller = new AbortController();
  const { stream, log } = open(t, server.url, { signal: controller.signal });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  stream.close();
  controller.abort();
  await delay(20);
  assert.deepEqual(log.map((e) => e.type), ['open', 'close']);
});

test('B-77 signal の中止の後に close() しても何もしない', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const controller = new AbortController();
  const { stream, log } = open(t, server.url, { signal: controller.signal });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  controller.abort();
  stream.close();
  assert.deepEqual(log.map((e) => e.type), ['open', 'close']);
});

test('B-78 signal の中止は close() と同じ(接続中、受信中、再接続待ち)', async (t) => {
  // 接続中
  const silent = await startServer(t, () => {
    // 応答しない
  });
  const c1 = new AbortController();
  const s1 = open(t, silent.url, { signal: c1.signal });
  await waitFor(() => silent.requests.length === 1, 'request');
  c1.abort();
  assert.equal(s1.stream.readyState, 'closed');
  assert.deepEqual(s1.log.map((e) => e.type), ['close']);

  // 受信中
  const live = await startServer(t, (_req, res) => sseHead(res));
  const c2 = new AbortController();
  const s2 = open(t, live.url, { signal: c2.signal });
  await waitFor(() => ofType(s2.log, 'open').length === 1, 'open');
  c2.abort();
  assert.deepEqual(s2.log.map((e) => e.type), ['open', 'close']);

  // 再接続待ち
  const ending = await startServer(t, (_req, res) => {
    sseHead(res);
    res.end();
  });
  const c3 = new AbortController();
  const s3 = open(t, ending.url, { signal: c3.signal, retryMs: 150 });
  await waitFor(() => ofType(s3.log, 'error').length === 1, 'waiting');
  c3.abort();
  await delay(300);
  assert.deepEqual(s3.log.map((e) => e.type), ['open', 'error', 'close']);
  assert.equal(ending.requests.length, 1);
});

test('B-79 close は close() の中で同期に出る。失敗で閉じるときは error の後に 1 回', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const { stream, log } = open(t, server.url);
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  let closedInside = false;
  stream.on('close', () => {
    closedInside = true;
  });
  stream.close();
  assert.equal(closedInside, true);

  const notFound = await startServer(t, (_req, res) => {
    res.writeHead(410);
    res.end();
  });
  const failed = open(t, notFound.url);
  await waitFor(() => ofType(failed.log, 'close').length === 1, 'closed by 410');
  assert.deepEqual(failed.log.map((e) => e.type), ['error', 'close']);
});

test('B-80 close() と signal の中止では error を出さない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const controller = new AbortController();
  const a = open(t, server.url, { signal: controller.signal });
  const b = open(t, server.url);
  await waitFor(() => ofType(a.log, 'message').length === 1 && ofType(b.log, 'message').length === 1, 'messages');
  controller.abort(new Error('reason'));
  b.stream.close();
  await delay(50);
  assert.equal(ofType(a.log, 'error').length, 0);
  assert.equal(ofType(b.log, 'error').length, 0);
});

test('B-81 受信中の close() で reader.cancel() が reject しても、未処理の reject にならない', async (t) => {
  const rejections = watchUnhandled(t);
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  for (let i = 0; i < 5; i += 1) {
    const { stream, log } = open(t, server.url);
    await waitFor(() => ofType(log, 'message').length === 1, 'message');
    stream.close();
  }
  await delay(50);
  assert.deepEqual(rejections, []);
});

test('B-91 閉じる失敗: error の中では closed、その中の close() は何もせず、close は error の後に 1 回', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(403);
    res.end();
  });
  const stream = createEventStream(server.url);
  t.after(() => stream.close());
  const order: string[] = [];
  stream.on('error', (err) => {
    order.push(`error:${stream.readyState}:${String(err.willRetry)}`);
    stream.close();
  });
  stream.on('error', () => order.push('error2'));
  stream.on('close', () => order.push('close'));
  await waitFor(() => order.includes('close'), 'close');
  await delay(20);
  assert.deepEqual(order, ['error:closed:false', 'error2', 'close']);
});

test('B-91 再接続する失敗: error の中では connecting、その中の close() でタイマーが止まる', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(503);
    res.end();
  });
  const stream = createEventStream(server.url, { retryMs: 0 });
  t.after(() => stream.close());
  const order: string[] = [];
  stream.on('error', (err) => {
    order.push(`error:${stream.readyState}:${String(err.willRetry)}`);
    stream.close();
  });
  stream.on('error', () => order.push('error2'));
  stream.on('close', () => order.push('close'));
  await waitFor(() => order.includes('close'), 'close');
  await delay(50);
  assert.deepEqual(order, ['error:connecting:true', 'close']);
  assert.equal(server.requests.length, 1);
});

// 1.10 同時実行と順序

test('B-82 同時に存在する接続は 1 本(再接続を繰り返しても重ならない)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: x\n\n');
    setTimeout(() => res.end(), 5);
  });
  const { log } = open(t, server.url, { retryMs: 0 });
  await waitFor(() => server.requests.length >= 10, 'ten requests');
  assert.equal(server.maxConcurrent(), 1);
  assert.ok(ofType(log, 'open').length >= 9);
});

test('B-83 1 回の切断で予約する再接続は 1 つ(error 1 回ごとにリクエスト 1 回)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: partial');
    setTimeout(() => res.socket?.destroy(), 5);
  });
  const { stream, log } = open(t, server.url, { retryMs: 20 });
  await waitFor(() => ofType(log, 'error').length >= 4, 'four errors');
  stream.close();
  await delay(60);
  const errors = ofType(log, 'error').length;
  assert.ok(server.requests.length === errors || server.requests.length === errors + 1, `${server.requests.length} vs ${errors}`);
  assert.equal(ofType(log, 'open').length, server.requests.length);
});

test('B-84 閉じた後に届いた読み取りの結果は捨てる(end も error も出さない)', async (t) => {
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined;
  stubFetch(t, async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controllerRef = controller;
      },
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  });
  const stream = createEventStream('http://stub.invalid/', { retryMs: 10 });
  const log = record(stream);
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  controllerRef?.enqueue(new TextEncoder().encode('data: 1\n\n'));
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  stream.close();
  // close() の後の enqueue と close は、どちらも結果として届かない
  try {
    controllerRef?.enqueue(new TextEncoder().encode('data: 2\n\n'));
    controllerRef?.close();
  } catch {
    // cancel 済みのストリームへの enqueue は投げることがある
  }
  await delay(50);
  assert.deepEqual(log.map((e) => e.type), ['open', 'message', 'close']);
});

test('B-84 閉じた後に fetch が失敗しても error を出さない', async (t) => {
  let rejectFetch: ((reason: unknown) => void) | undefined;
  stubFetch(t, () =>
    new Promise<Response>((_resolve, reject) => {
      rejectFetch = reject;
    }),
  );
  const { stream, log } = open(t, 'http://stub.invalid/', { retryMs: 10 });
  await waitFor(() => rejectFetch, 'fetch called');
  stream.close();
  rejectFetch?.(new TypeError('fetch failed'));
  await delay(30);
  assert.deepEqual(log.map((e) => e.type), ['close']);
});
