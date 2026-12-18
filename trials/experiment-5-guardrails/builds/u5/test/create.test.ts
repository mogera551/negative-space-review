import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventStream, DEFAULT_RETRY_MS, type EventStream } from '../src/index.js';
import { InvariantError } from '../src/assert.js';
import { delay, ofType, open, record, sseHead, startServer, waitFor } from './helpers.js';

function closeQuietly(stream: EventStream): void {
  stream.close();
}

test('B-01a URL として解釈できない url は TypeError', () => {
  for (const url of ['', 'not a url', '/relative/path', 'http://']) {
    assert.throws(() => createEventStream(url), TypeError, url);
  }
});

test('B-01b http: と https: 以外のスキームは TypeError', () => {
  for (const url of ['ftp://example.com/', 'file:///etc/hosts', 'data:text/plain,x', 'ws://example.com/']) {
    assert.throws(() => createEventStream(url), TypeError, url);
  }
});

test('B-01c url が string でも URL でもなければ TypeError', () => {
  for (const url of [123, null, undefined, {}, ['http://x/']]) {
    assert.throws(() => createEventStream(url as unknown as string), TypeError);
  }
});

test('B-01 成り立つ側: string と URL を受け付ける', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const a = open(t, server.url);
  const b = open(t, new URL(server.url));
  await waitFor(() => ofType(a.log, 'open').length === 1 && ofType(b.log, 'open').length === 1, 'both open');
});

test('B-02a options を省略できる', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const stream = createEventStream(server.url);
  t.after(() => closeQuietly(stream));
  const log = record(stream);
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
});

test('B-02b options が object でなければ TypeError', () => {
  for (const options of [null, 5, 'x', true]) {
    assert.throws(() => createEventStream('http://127.0.0.1:1/', options as never), TypeError);
  }
});

test('B-03 headers を指定しなければ、利用者のヘッダーなしで接続する', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const { log } = open(t, server.url, {});
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  const headers = server.requests[0]?.headers;
  assert.equal(headers?.['accept'], 'text/event-stream');
  assert.equal(headers?.['last-event-id'], undefined);
  assert.equal(server.requests[0]?.method, 'GET');
});

test('B-04a 不正なヘッダーは TypeError', () => {
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { headers: { 'bad name': 'x' } }), TypeError);
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { headers: { 'x-a': 'line\nbreak' } }), TypeError);
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { headers: { 'x-a': '日本' } }), TypeError);
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { headers: 5 as never }), TypeError);
});

test('B-04b headers は Record、Headers、[名前, 値] の配列を受け付ける', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const a = open(t, server.url, { headers: { 'x-form': 'record' } });
  const b = open(t, server.url, { headers: new Headers({ 'x-form': 'headers' }) });
  const c = open(t, server.url, { headers: [['x-form', 'array']] });
  await waitFor(
    () => [a, b, c].every((s) => ofType(s.log, 'open').length === 1),
    'all open',
  );
  const forms = server.requests.map((r) => r.headers['x-form']).sort();
  assert.deepEqual(forms, ['array', 'headers', 'record']);
});

test('B-05 利用者の Last-Event-ID は、id を受け取るまで送る', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end('data: no id\n\n');
  });
  const { log } = open(t, server.url, { headers: { 'Last-Event-ID': 'user-1' }, retryMs: 10 });
  await waitFor(() => server.requests.length >= 2 && ofType(log, 'open').length >= 2, 'reconnected');
  assert.equal(server.requests[0]?.headers['last-event-id'], 'user-1');
  assert.equal(server.requests[1]?.headers['last-event-id'], 'user-1');
});

test('B-06 Accept を指定しなければ text/event-stream を付け、指定すればそのまま', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const a = open(t, server.url, { headers: { 'x-n': 'a' } });
  const b = open(t, server.url, { headers: { 'x-n': 'b', Accept: 'text/event-stream, */*;q=0.1' } });
  await waitFor(() => ofType(a.log, 'open').length === 1 && ofType(b.log, 'open').length === 1, 'open');
  const byName = new Map(server.requests.map((r) => [r.headers['x-n'], r.headers['accept']]));
  assert.equal(byName.get('a'), 'text/event-stream');
  assert.equal(byName.get('b'), 'text/event-stream, */*;q=0.1');
  assert.equal(server.requests[0]?.headers['cache-control'], undefined);
});

test('B-07 retryMs を省略すると既定の 3000ms(500ms では再接続しない)', async (t) => {
  assert.equal(DEFAULT_RETRY_MS, 3000);
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.end();
  });
  const { log } = open(t, server.url);
  await waitFor(() => ofType(log, 'error').length === 1, 'end');
  await delay(500);
  assert.equal(server.requests.length, 1);
});

test('B-08a retryMs が負なら RangeError', () => {
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs: -1 }), RangeError);
});

test('B-08b retryMs が NaN、±Infinity なら RangeError', () => {
  for (const retryMs of [NaN, Infinity, -Infinity]) {
    assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs }), RangeError);
  }
});

test('B-08c retryMs が小数なら RangeError', () => {
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs: 1.5 }), RangeError);
});

test('B-08d retryMs が 2147483647 を超えたら RangeError。0 と 2147483647 は受け付ける', () => {
  assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs: 2147483648 }), RangeError);
  for (const retryMs of [0, 2147483647]) {
    const stream = createEventStream('http://127.0.0.1:1/', { retryMs });
    stream.close();
  }
});

test('B-08e retryMs が number でなければ TypeError', () => {
  for (const retryMs of ['100', null, {}]) {
    assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs: retryMs as never }), TypeError);
  }
});

test('B-09 signal がなくても動き、close() で終わる', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  stream.close();
  assert.equal(stream.readyState, 'closed');
  assert.deepEqual(log.map((e) => e.type), ['open', 'close']);
});

test('B-10 中止済みの signal: 接続せず最初から closed、close を次のマイクロタスクで 1 回', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const signal = AbortSignal.abort();
  const stream = createEventStream(server.url, { signal });
  assert.equal(stream.readyState, 'closed');
  const log = record(stream); // 生成の直後に付けたリスナーも 'close' を受け取る
  assert.equal(log.length, 0);
  await Promise.resolve();
  await delay(50);
  assert.deepEqual(log.map((e) => e.type), ['close']);
  assert.equal(server.requests.length, 0);
  stream.close();
  assert.deepEqual(log.map((e) => e.type), ['close']);
});

test('B-10 成り立つ側: 中止されていない signal なら接続する', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const controller = new AbortController();
  const { log } = open(t, server.url, { signal: controller.signal });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  controller.abort();
});

test('B-11 signal が AbortSignal でなければ TypeError', () => {
  for (const signal of [{}, { aborted: false }, 'x', null]) {
    assert.throws(() => createEventStream('http://127.0.0.1:1/', { signal: signal as never }), TypeError);
  }
});

test('B-12 グローバルの fetch がある(ないときは到達不能として InvariantError)', () => {
  assert.equal(typeof globalThis.fetch, 'function');
  const saved = globalThis.fetch;
  try {
    // @ts-expect-error 到達不能の確認のために一時的に消す
    delete globalThis.fetch;
    assert.throws(() => createEventStream('http://127.0.0.1:1/'), InvariantError);
  } finally {
    globalThis.fetch = saved;
  }
});

test('B-13 生成すると、ほかに呼ばなくても最初の接続を始める', async (t) => {
  const server = await startServer(t, (_req, res) => sseHead(res));
  const { stream } = open(t, server.url);
  assert.equal(stream.readyState, 'connecting');
  await waitFor(() => server.requests.length === 1, 'request');
});

test('B-93 on() の listener が関数でなければ TypeError。閉じた後も検査する', () => {
  const stream = createEventStream('http://127.0.0.1:1/', { signal: AbortSignal.abort() });
  assert.throws(() => stream.on('message', 'x' as never), TypeError);
  assert.throws(() => stream.on('open', null as never), TypeError);
  const untyped = stream as unknown as { on(name: string, listener: unknown): void };
  assert.throws(() => untyped.on('nope', () => {}), TypeError);
});

test('B-94 url に渡した URL を後から書き換えても、生成時の url に接続する', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end();
  });
  const url = new URL(`${server.origin}/original`);
  const { log } = open(t, url, { retryMs: 10 });
  url.pathname = '/changed';
  await waitFor(() => server.requests.length >= 2 && ofType(log, 'open').length >= 2, 'reconnected');
  assert.deepEqual(server.requests.slice(0, 2).map((r) => r.path), ['/original', '/original']);
});
