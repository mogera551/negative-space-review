import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { delay, ofType, open, runFixture, sseHead, startServer, waitFor } from './helpers.js';

/** サーバーが受け取った Last-Event-ID を、UTF-8 として読み直す */
function receivedId(value: string | string[] | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  return Buffer.from(value, 'latin1').toString('utf8');
}

/** 1 回目の接続で body を送って終え、2 回目の接続のリクエストを返す */
async function secondRequest(t: TestContext, firstBody: string, headers?: Record<string, string>) {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end(firstBody);
  });
  const { log } = open(t, server.url, { retryMs: 10, ...(headers === undefined ? {} : { headers }) });
  await waitFor(() => server.requests.length >= 2 && ofType(log, 'open').length >= 2, 'second connection');
  return { first: server.requests[0], second: server.requests[1], log };
}

test('B-60 signal の中止による切断では再接続しない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.write('data: 1\n\n');
  });
  const controller = new AbortController();
  const { stream, log } = open(t, server.url, { retryMs: 10, signal: controller.signal });
  await waitFor(() => ofType(log, 'message').length === 1, 'message');
  controller.abort();
  assert.equal(stream.readyState, 'closed');
  await delay(80);
  assert.equal(server.requests.length, 1);
  assert.deepEqual(log.map((e) => e.type), ['open', 'message', 'close']);
});

test('B-61 再接続の回数に上限はない(15 回続けて失敗した後も再接続して開く)', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    if (index < 15) {
      res.writeHead(503);
      res.end();
      return;
    }
    sseHead(res);
  });
  const { log } = open(t, server.url, { retryMs: 0 });
  await waitFor(() => ofType(log, 'open').length === 1, 'open after failures');
  assert.equal(ofType(log, 'error').length, 15);
  assert.equal(ofType(log, 'close').length, 0);
});

test('B-62 続けて失敗しても再接続間隔は伸ばさない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    res.writeHead(503);
    res.end();
  });
  open(t, server.url, { retryMs: 60 });
  await waitFor(() => server.requests.length >= 6, 'six requests');
  const times = server.requests.slice(0, 6).map((r) => r.receivedAt);
  const gaps = times.slice(1).map((time, i) => time - (times[i] ?? time));
  for (const gap of gaps) {
    assert.ok(gap >= 45 && gap < 400, `gap ${gap}`);
  }
  const first = gaps[0] ?? 0;
  const last = gaps[gaps.length - 1] ?? 0;
  assert.ok(last < first * 2 + 100, `gaps ${gaps.join(',')}`);
});

test('B-63 サーバーの retry がなければ retryMs で再接続する', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end('data: a\n\n');
  });
  open(t, server.url, { retryMs: 250 });
  await waitFor(() => server.requests.length >= 2, 'second request', 3000);
  const gap = (server.requests[1]?.receivedAt ?? 0) - (server.requests[0]?.receivedAt ?? 0);
  assert.ok(gap >= 230, `gap ${gap}`);
});

test('B-63 成り立つ側: サーバーの retry に従い、後の再接続にも持ち越す', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end('retry: 20\n\n');
    if (index === 1) res.end('data: no retry here\n\n');
  });
  open(t, server.url, { retryMs: 5000 });
  await waitFor(() => server.requests.length >= 3, 'third request', 1500);
});

test('B-64 再接続を待つ間の readyState は connecting', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end();
  });
  const { stream, log } = open(t, server.url, { retryMs: 300 });
  await waitFor(() => ofType(log, 'error').length === 1, 'end');
  assert.equal(ofType(log, 'error')[0]?.state, 'connecting');
  await delay(100);
  assert.equal(stream.readyState, 'connecting');
  assert.equal(server.requests.length, 1);
});

test('B-65 再接続待ちで close() したら、タイマーの時刻が来ても接続しない', async (t) => {
  const server = await startServer(t, (_req, res) => {
    sseHead(res);
    res.end();
  });
  const { stream, log } = open(t, server.url, { retryMs: 100 });
  await waitFor(() => ofType(log, 'error').length === 1, 'end');
  stream.close();
  await delay(250);
  assert.equal(server.requests.length, 1);
  assert.deepEqual(log.map((e) => e.type), ['open', 'error', 'close']);
});

test('B-66a 一度も id を受け取っていなければ、再接続で Last-Event-ID を付けない', async (t) => {
  const { second } = await secondRequest(t, 'data: no id\n\n');
  assert.equal(second?.headers['last-event-id'], undefined);
});

test('B-66a 成り立つ側: 受け取った id を再接続で送る', async (t) => {
  const { second } = await secondRequest(t, 'id: 41\ndata: a\n\nid: 42\ndata: b\n\n');
  assert.equal(second?.headers['last-event-id'], '42');
});

test('B-66b 空の id でリセットされたら Last-Event-ID を付けない', async (t) => {
  const { second } = await secondRequest(t, 'id: 1\ndata: a\n\nid:\ndata: b\n\n');
  assert.equal(second?.headers['last-event-id'], undefined);
});

test('B-67 U+0100 以上の文字を含む id は UTF-8 のバイト列で送る', async (t) => {
  const { second } = await secondRequest(t, 'id: 日本-1\ndata: a\n\n');
  assert.equal(receivedId(second?.headers['last-event-id']), '日本-1');
});

test('B-68 前後に空白がある id は、fetch が取り除いた値が届く', async (t) => {
  const { second, log } = await secondRequest(t, 'id:  a \ndata: x\n\n');
  assert.equal(ofType(log, 'message')[0]?.ev.id, ' a ');
  assert.equal(second?.headers['last-event-id'], 'a');
});

test('B-69 最初の接続では Last-Event-ID を付けない', async (t) => {
  const { first } = await secondRequest(t, 'id: 1\ndata: a\n\n');
  assert.equal(first?.headers['last-event-id'], undefined);
});

test('B-70 リダイレクトされていても、再接続は元の url に行う', async (t) => {
  const server = await startServer(t, (req, res) => {
    if (req.url === '/start') {
      res.writeHead(307, { location: '/stream' });
      res.end();
      return;
    }
    sseHead(res);
    res.end('data: a\n\n');
  });
  const { log } = open(t, `${server.origin}/start`, { retryMs: 10 });
  await waitFor(() => ofType(log, 'open').length >= 2, 'reconnected');
  assert.deepEqual(server.requests.slice(0, 4).map((r) => r.path), ['/start', '/stream', '/start', '/stream']);
});

test('B-71 渡した Headers を後から書き換えても、生成時の写しを送る', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    if (index === 0) res.end();
  });
  const headers = new Headers({ 'x-token': 'original' });
  const { log } = open(t, server.url, { retryMs: 10, headers });
  headers.set('x-token', 'changed');
  headers.set('x-added', 'yes');
  await waitFor(() => ofType(log, 'open').length >= 2, 'reconnected');
  for (const request of server.requests.slice(0, 2)) {
    assert.equal(request.headers['x-token'], 'original');
    assert.equal(request.headers['x-added'], undefined);
  }
});

test('B-72 再接続の後に同じ id のイベントが来ても、取り除かずに配信する', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    res.write('id: 7\ndata: same\n\n');
    if (index === 0) res.end();
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'message').length >= 2, 'two messages');
  assert.deepEqual(
    ofType(log, 'message').slice(0, 2).map((m) => [m.ev.id, m.ev.data]),
    [
      ['7', 'same'],
      ['7', 'same'],
    ],
  );
});

test('B-87 U+0080〜U+00FF の文字を含む id も UTF-8 で送る', async (t) => {
  const { second } = await secondRequest(t, 'id: café\ndata: a\n\n');
  const raw = second?.headers['last-event-id'];
  assert.equal(typeof raw, 'string');
  assert.deepEqual([...Buffer.from(raw as string, 'latin1')], [...Buffer.from('café', 'utf8')]);
  assert.equal(receivedId(raw), 'café');
});

test('B-88 空白とタブだけの id は Last-Event-ID を付けない', async (t) => {
  const a = await secondRequest(t, 'id:   \ndata: a\n\n');
  assert.equal(ofType(a.log, 'message')[0]?.ev.id, '  ');
  assert.equal(a.second?.headers['last-event-id'], undefined);
  const b = await secondRequest(t, 'id: \t \ndata: a\n\n');
  assert.equal(b.second?.headers['last-event-id'], undefined);
});

test('B-89 利用者が Last-Event-ID を渡していても、サーバーが id を空にしたら付けない', async (t) => {
  const { first, second } = await secondRequest(t, 'id: 5\ndata: a\n\nid:\ndata: b\n\n', { 'Last-Event-ID': 'user-0' });
  assert.equal(first?.headers['last-event-id'], 'user-0');
  assert.equal(second?.headers['last-event-id'], undefined);
});

test('B-89 成り立つ側: 受け取った id は利用者の Last-Event-ID を上書きする', async (t) => {
  const { second } = await secondRequest(t, 'id: 5\ndata: a\n\n', { 'Last-Event-ID': 'user-0' });
  assert.equal(second?.headers['last-event-id'], '5');
});

test('B-92 再接続待ちのタイマーはプロセスを生かす(子プロセスで確認)', async () => {
  const result = (await runFixture('timer-ref')) as { errors: number };
  assert.equal(result.errors, 3);
});

test('B-97 符号化した Last-Event-ID は NUL、CR、LF を含まない(多バイト文字でも送れる)', async (t) => {
  const id = 'é日本🎉~';
  const { second } = await secondRequest(t, `id: ${id}\ndata: a\n\n`);
  const raw = second?.headers['last-event-id'];
  assert.equal(typeof raw, 'string');
  assert.doesNotMatch(raw as string, /[\0\r\n]/);
  assert.equal(receivedId(raw), id);
});

test('B-30c 再接続した後の本文の先頭の BOM も取り除く', async (t) => {
  const server = await startServer(t, (_req, res, index) => {
    sseHead(res);
    res.write(Buffer.from([0xef, 0xbb, 0xbf]));
    res.write(`data: ${index}\n\n`);
    if (index === 0) res.end();
  });
  const { log } = open(t, server.url, { retryMs: 10 });
  await waitFor(() => ofType(log, 'message').length >= 2, 'two messages');
  assert.deepEqual(ofType(log, 'message').slice(0, 2).map((m) => m.ev.data), ['0', '1']);
});
