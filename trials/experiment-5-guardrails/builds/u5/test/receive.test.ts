import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventStream, type EventStreamMessage } from '../src/index.js';
import { delay, ofType, open, record, runFixture, sseHead, startServer, waitFor } from './helpers.js';

// 1.4 受信

test('B-23a 本文の途中の読み取りの失敗は error(network、willRetry)のあと再接続する', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) {
      res.write('data: first\n\ndata: partial');
      setTimeout(() => res.socket?.destroy(), 30);
    }
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length >= 2, 'reconnected');
  const error = ofType(log, 'error')[0];
  assert.equal(error?.err.kind, 'network');
  assert.equal(error?.err.willRetry, true);
  assert.equal(error?.state, 'connecting');
  // 途中で切れたイベントは配信しない(SPEC-56)
  assert.deepEqual(ofType(log, 'message').map((m) => m.ev.data), ['first']);
});

test('B-23b 受信中の close() は読み取りを止め、error を出さず再接続しない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: a\n\n');
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  stream.close();
  await delay(80);
  assert.deepEqual(log.map((e) => e.type), ['open', 'message', 'close']);
  assert.equal(server.requests.length, 1);
});

test('B-24 サーバーが本文を終えたら error(end、willRetry)のあと再接続する', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end('data: bye\n\n');
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length >= 2, 'reconnected');
  const error = ofType(log, 'error')[0];
  assert.equal(error?.err.kind, 'end');
  assert.equal(error?.err.willRetry, true);
  assert.equal(error?.err.status, undefined);
  assert.deepEqual(log.slice(0, 4).map((e) => e.type), ['open', 'message', 'error', 'open']);
});

test('B-25 無通信の時間に上限はない(長い無通信の後もそのまま受け取る)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    setTimeout(() => res.write('data: late\n\n'), 500);
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length === 1, 'open');
  await delay(300);
  assert.equal(stream.readyState, 'open');
  assert.equal(ofType(log, 'error').length, 0);
  const message = await waitFor(() => ofType(log, 'message')[0], 'late message');
  assert.equal(message.ev.data, 'late');
});

test('B-26 fetch の本文のチャンクは Uint8Array(実際の接続で受け取れる)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write(Buffer.from('data: bytes\n\n'));
  });
  const { log } = open(t, server.url);
  await waitFor(() => ofType(log, 'message')[0], 'message');
});

test('B-26 到達不能の検査: Uint8Array 以外のチャンクは InvariantError(子プロセスで確認)', async () => {
  const result = (await runFixture('invariant', ['non-uint8'])) as { name: string; message: string };
  assert.equal(result.name, 'InvariantError');
  assert.match(result.message, /B-26/);
});

test('B-28〜B-32 接続を通しても、UTF-8 と行末を解釈する', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write(Buffer.from([0xef, 0xbb, 0xbf]));
    res.write('data: 日本\r\n');
    res.write('data: x\r');
    res.write('\n\r\n');
  });
  const { log } = open(t, server.url);
  const message = await waitFor(() => ofType(log, 'message')[0], 'message');
  assert.equal(message.ev.data, '日本\nx');
});

// 1.7 配信

test('B-51 名前付きイベントも message に届け、event に type を入れる', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('event: update\ndata: 1\n\nevent: open\ndata: 2\n\nevent: error\ndata: 3\n\nevent: close\ndata: 4\n\ndata: 5\n\n');
  });
  const { log } = open(t, server.url);
  await waitFor(() => ofType(log, 'message').length === 5, 'five messages');
  assert.deepEqual(
    ofType(log, 'message').map((m) => [m.ev.event, m.ev.data]),
    [
      ['update', '1'],
      ['open', '2'],
      ['error', '3'],
      ['close', '4'],
      ['message', '5'],
    ],
  );
  // サーバーの "open"、"error"、"close" は組み込みのイベントにならない
  assert.equal(ofType(log, 'open').length, 1);
  assert.equal(ofType(log, 'error').length, 0);
  assert.equal(ofType(log, 'close').length, 0);
});

test('B-52 id は last event ID。未受信と空では持たず、id 行のないイベントは前の値を引き継ぐ', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: a\n\nid: 1\ndata: b\n\ndata: c\n\nid:\ndata: d\n\n');
  });
  const { log } = open(t, server.url);
  await waitFor(() => ofType(log, 'message').length === 4, 'four messages');
  const evs = ofType(log, 'message').map((m) => m.ev);
  assert.deepEqual(evs.map((e) => e.id), [undefined, '1', '1', undefined]);
  assert.equal(Object.hasOwn(evs[0] as EventStreamMessage, 'id'), false);
  assert.equal(Object.hasOwn(evs[3] as EventStreamMessage, 'id'), false);
});

test('B-53 リスナーの中で close() したら、同じチャンクの残りのイベントを配信しない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\ndata: 2\n\ndata: 3\n\n');
  });
  const stream = createEventStream(server.url, { retryMs: 10 });
  t.after(() => stream.close());
  const received: string[] = [];
  stream.on('message', (ev) => {
    received.push(ev.data);
    stream.close();
  });
  const log = record(stream);
  await waitFor(() => ofType(log, 'close').length === 1, 'close');
  await delay(50);
  assert.deepEqual(received, ['1']);
  assert.equal(ofType(log, 'message').length, 0);
});

test('B-54a open、message、close のリスナーがなくても何も起きない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const stream = createEventStream(server.url, { retryMs: 10 });
  t.after(() => stream.close());
  await waitFor(() => stream.readyState === 'open', 'open');
  await delay(30);
  stream.close();
  assert.equal(stream.readyState, 'closed');
});

test('B-54b error のリスナーがなくても例外にならない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(404);
    res.end();
  });
  const stream = createEventStream(server.url, { retryMs: 10 });
  t.after(() => stream.close());
  const closed: string[] = [];
  stream.on('close', () => closed.push('close'));
  await waitFor(() => closed.length === 1, 'close');
  assert.equal(stream.readyState, 'closed');
});

interface ListenerFixtureResult {
  readonly received: string[];
  readonly uncaught: string[];
  readonly state: string;
}

test('B-55a 同期に例外を投げるリスナー: ほかのリスナーと読み取りは続き、例外は投げ直される', async () => {
  const result = (await runFixture('listener-errors', ['sync'])) as ListenerFixtureResult;
  assert.deepEqual(result.received, ['1', '2']);
  assert.deepEqual(result.uncaught, ['boom 1', 'boom 2']);
});

test('B-55b reject する Promise を返すリスナー: 理由が投げ直され、読み取りは続く', async () => {
  const result = (await runFixture('listener-errors', ['reject'])) as ListenerFixtureResult;
  assert.deepEqual(result.received, ['1', '2']);
  assert.deepEqual(result.uncaught, ['rejected 1', 'rejected 2']);
});

test('B-55b then の読み出しが投げる戻り値: 投げ直され、読み取りは続く', async () => {
  const result = (await runFixture('listener-errors', ['then-throws'])) as ListenerFixtureResult;
  assert.deepEqual(result.received, ['1', '2']);
  assert.deepEqual(result.uncaught, ['then getter 1', 'then getter 2']);
});

test('B-55c thenable でない戻り値(値、then のないオブジェクト、解決する Promise)は何もしない', async () => {
  const result = (await runFixture('listener-errors', ['plain'])) as ListenerFixtureResult;
  assert.deepEqual(result.received, ['1', '2']);
  assert.deepEqual(result.uncaught, []);
});

test('B-56 同じ関数を 2 回登録しても 1 回だけ呼ぶ', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const { stream, log } = open(t, server.url);
  let calls = 0;
  const listener = (): void => {
    calls += 1;
  };
  stream.on('message', listener);
  stream.on('message', listener);
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  assert.equal(calls, 1);
});

test('B-57 配信の途中で登録したリスナーは、次の配信から呼ぶ', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
    setTimeout(() => res.write('data: 2\n\n'), 50);
  });
  const { stream, log } = open(t, server.url);
  const late: string[] = [];
  let added = false;
  stream.on('message', () => {
    if (!added) {
      added = true;
      stream.on('message', (ev) => late.push(ev.data));
    }
  });
  await waitFor(() => ofType(log, 'message').length === 2, 'two messages');
  assert.deepEqual(late, ['2']);
});

test('B-58 4 つ以外の名前は TypeError', () => {
  const stream = createEventStream('http://127.0.0.1:1/', { signal: AbortSignal.abort() });
  const untyped = stream as unknown as { on(name: unknown, listener: unknown): void };
  for (const name of ['opened', 'messages', '', 'Close', 'update', 1, null]) {
    assert.throws(() => untyped.on(name, () => {}), TypeError, String(name));
  }
});

test('B-59 close を出し終えた後に登録したリスナーは呼ばない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const { stream, log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  stream.close();
  const late: string[] = [];
  stream.on('close', () => late.push('close'));
  stream.on('message', () => late.push('message'));
  stream.on('error', () => late.push('error'));
  stream.close();
  await delay(50);
  assert.deepEqual(late, []);
});

test('B-59 閉じてから close を出すまでの間に登録した close のリスナーは呼ぶ(error の中、中止済みの signal)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(404);
    res.end();
  });
  const stream = createEventStream(server.url);
  t.after(() => stream.close());
  const order: string[] = [];
  stream.on('error', () => {
    order.push(`error:${stream.readyState}`);
    stream.on('close', () => order.push('late close'));
  });
  await waitFor(() => order.includes('late close'), 'late close');
  assert.deepEqual(order, ['error:closed', 'late close']);
});

test('B-95 message のオブジェクトは凍結され、全リスナーで同じもの', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('id: 3\ndata: x\n\n');
  });
  const { stream, log } = open(t, server.url);
  const seen: EventStreamMessage[] = [];
  stream.on('message', (ev) => {
    seen.push(ev);
    assert.throws(() => {
      (ev as { data: string }).data = 'changed';
    }, TypeError);
  });
  stream.on('message', (ev) => seen.push(ev));
  await waitFor(() => seen.length === 2, 'two listeners');
  assert.equal(seen[0], seen[1]);
  assert.ok(Object.isFrozen(seen[0]));
  assert.deepEqual(seen[0], { event: 'message', data: 'x', id: '3' });
  assert.equal(ofType(log, 'message')[0]?.ev, seen[0]);
});

test('B-96 リスナーの中で close() したら、同じイベントの残りのリスナーは呼ばない(close は呼ぶ)', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const stream = createEventStream(server.url);
  t.after(() => stream.close());
  const order: string[] = [];
  stream.on('message', () => {
    order.push('first');
    stream.close();
  });
  stream.on('message', () => order.push('second'));
  stream.on('close', () => order.push('close'));
  await waitFor(() => order.includes('close'), 'close');
  await delay(20);
  assert.deepEqual(order, ['first', 'close']);
});
