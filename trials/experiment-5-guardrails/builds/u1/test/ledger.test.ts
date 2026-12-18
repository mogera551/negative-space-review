/**
 * 台帳(ledger.md)の本体側の行を、1 行につき 1 つ以上のテストで確かめる。否定側の行も含む。
 * 偽の fetch(test/helpers/fake-network.ts)と偽のタイマーを使う。
 * テスト名の先頭の B-xx / QQ-xx が台帳 / questions-2.md の行に対応する。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventStream, type EventStreamOptions } from '../src/index.js';
import { type FakeNetwork, installFakes, settle } from './helpers/fake-network.js';
import { msg, record } from './helpers/record.js';
import { latin1OfUtf8 } from './helpers/reference.js';

const URL_OK = 'http://example.test/sse';

let net: FakeNetwork;
let restore: () => void;

beforeEach(() => {
  ({ net, restore } = installFakes());
});
afterEach(() => {
  restore();
});

function start(options?: EventStreamOptions, url: string | URL = URL_OK) {
  const stream = createEventStream(url, options);
  return { stream, ...record(stream) };
}

/** C-REQ の要求に 200 で応えて OPEN にする。 */
async function openStream(options?: EventStreamOptions) {
  const s = start(options);
  net.last.respond();
  await settle();
  expect(s.stream.readyState).toBe('open');
  return s;
}

/** OPEN の接続を EOF で終わらせて C-WAIT にする。 */
async function toWaiting(options?: EventStreamOptions) {
  const s = await openStream(options);
  net.last.end();
  await settle();
  expect(s.stream.readyState).toBe('connecting');
  return s;
}

// ---------------------------------------------------------------------------
describe('ledger §1.1 生成', () => {
  it('B-01: 解析できない URL は SyntaxError を同期的に投げ、要求を送らない', () => {
    for (const bad of ['http://[', '', '/relative', 'not a url']) {
      let thrown: unknown;
      try {
        createEventStream(bad);
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeInstanceOf(DOMException);
      expect((thrown as DOMException).name).toBe('SyntaxError');
    }
    expect(net.requests).toHaveLength(0);
  });

  it('B-01: 解析できる URL(string と URL)は受け付ける(成立側)', () => {
    start(undefined, URL_OK).stream.close();
    start(undefined, new URL('https://example.test/x')).stream.close();
    expect(net.requests.map((r) => r.url)).toEqual([URL_OK, 'https://example.test/x']);
  });

  it('B-02: http/https 以外の scheme は SyntaxError', () => {
    for (const bad of ['data:text/event-stream,data:x', 'file:///tmp/x', 'ws://example.test/', 'ftp://example.test/', 'blob:http://x/1']) {
      expect(() => createEventStream(bad)).toThrow(expect.objectContaining({ name: 'SyntaxError' }) as Error);
    }
    expect(net.requests).toHaveLength(0);
  });

  it('B-03: options を省略できる(既定値で接続する)', async () => {
    const { stream } = start();
    expect(stream.readyState).toBe('connecting');
    expect(net.requests).toHaveLength(1);
    stream.close();
    await settle();
  });

  it('QQ-01: options が undefined でもオブジェクトでもなければ TypeError', () => {
    for (const bad of [null, 1, 'x', true]) {
      expect(() => createEventStream(URL_OK, bad as unknown as EventStreamOptions)).toThrow(TypeError);
    }
    expect(net.requests).toHaveLength(0);
  });

  it('B-04: 不正な headers は TypeError を同期的に投げ、要求を送らない', () => {
    const bad: unknown[] = [{ 'bad name': 'x' }, { x: '日本' }, { x: 'a\r\nb' }, [['only-one']], 42];
    for (const headers of bad) {
      expect(() => createEventStream(URL_OK, { headers: headers as Record<string, string> })).toThrow(TypeError);
    }
    expect(net.requests).toHaveLength(0);
  });

  it('B-04: 妥当な headers(オブジェクト、配列、Headers)は要求に載る(成立側)', () => {
    start({ headers: { 'x-a': '1' } }).stream.close();
    start({ headers: [['x-a', '2']] }).stream.close();
    start({ headers: new Headers({ 'x-a': '3' }) }).stream.close();
    expect(net.requests.map((r) => r.headers.get('x-a'))).toEqual(['1', '2', '3']);
  });

  it('B-05: retryMs を省略すると 3000 ms で再接続する', async () => {
    await toWaiting();
    vi.advanceTimersByTime(2999);
    expect(net.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
  });

  it('B-06: 数値以外の retryMs は TypeError、範囲外は RangeError', () => {
    for (const bad of ['100', null, {}]) {
      expect(() => createEventStream(URL_OK, { retryMs: bad as unknown as number })).toThrow(TypeError);
    }
    for (const bad of [Number.NaN, Infinity, -Infinity, -1, 1.5, 2147483648]) {
      expect(() => createEventStream(URL_OK, { retryMs: bad })).toThrow(RangeError);
    }
    expect(net.requests).toHaveLength(0);
  });

  it('B-06: 0 と 2147483647 は受け付ける(成立側の境界)', async () => {
    await toWaiting({ retryMs: 0 });
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    start({ retryMs: 2147483647 }).stream.close();
  });

  it('B-07: signal を省略しても close() で終われる', async () => {
    const { stream, log } = await openStream();
    stream.close();
    await settle();
    expect(log).toEqual(['open@open', 'close@closed']);
  });

  it('B-08: 生成時に中止済みの signal なら、要求を送らず closed で返し、close を 1 回だけ配信する', async () => {
    const ac = new AbortController();
    ac.abort();
    const { stream, log } = start({ signal: ac.signal });
    expect(stream.readyState).toBe('closed');
    expect(log).toEqual([]); // SPEC-14: 生成中には配信しない
    await settle();
    expect(log).toEqual(['close@closed']);
    expect(net.requests).toHaveLength(0);
  });

  it('B-08: 中止されていない signal なら接続を始める(否定側)', () => {
    const ac = new AbortController();
    const { stream } = start({ signal: ac.signal });
    expect(stream.readyState).toBe('connecting');
    expect(net.requests).toHaveLength(1);
    stream.close();
  });

  it('B-09: AbortSignal でない signal(null を含む)は TypeError', () => {
    for (const bad of [null, {}, { aborted: false, addEventListener() {} }, 'x']) {
      expect(() => createEventStream(URL_OK, { signal: bad as unknown as AbortSignal })).toThrow(TypeError);
    }
    expect(net.requests).toHaveLength(0);
  });

  it('QQ-02: 検証は url → options の順(両方不正なら SyntaxError)', () => {
    expect(() => createEventStream('::bad', { retryMs: -1 })).toThrow(expect.objectContaining({ name: 'SyntaxError' }) as Error);
    expect(() => createEventStream(URL_OK, { headers: { 'bad name': 'x' }, retryMs: -1 })).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.2 接続要求', () => {
  it('B-10: 「最後のイベント ID」が空なら Last-Event-ID を付けず、空でなければ付ける', async () => {
    const { stream } = await openStream({ retryMs: 10 });
    expect(net.requests[0]?.headers.has('last-event-id')).toBe(false);
    net.last.send('id: 42\ndata: a\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(10);
    expect(net.requests[1]?.headers.get('last-event-id')).toBe('42');
    // id: を空にすると、次の要求には付かない。
    net.last.respond();
    await settle();
    net.last.send('id\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(10);
    expect(net.requests[2]?.headers.has('last-event-id')).toBe(false);
    stream.close();
  });

  it('B-11: U+0100 以上の文字を含む id は UTF-8 → latin1 にして送る。前後の空白は Headers が取り除く', async () => {
    const { stream } = await openStream({ retryMs: 10 });
    net.last.send('id: 日本😀é\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(10);
    expect(net.last.headers.get('last-event-id')).toBe(latin1OfUtf8('日本😀é'));
    net.last.respond();
    await settle();
    net.last.send('id:   x \n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(10);
    expect(net.last.headers.get('last-event-id')).toBe('x');
    stream.close();
  });

  it('B-12: 利用者の Accept は text/event-stream で上書きし、利用者の Last-Event-ID は初期値として送る', async () => {
    const { stream, messages } = await openStream({
      retryMs: 10,
      headers: { Accept: 'application/json', 'Last-Event-ID': 'saved-7', 'X-Keep': 'k' },
    });
    const first = net.requests[0];
    expect(first?.headers.get('accept')).toBe('text/event-stream');
    expect(first?.headers.get('last-event-id')).toBe('saved-7');
    expect(first?.headers.get('x-keep')).toBe('k');
    net.last.send('data: a\n\nid: 8\ndata: b\n\n');
    net.last.end();
    await settle();
    expect(messages).toEqual([
      { event: 'message', data: 'a', id: 'saved-7' },
      { event: 'message', data: 'b', id: '8' },
    ]);
    vi.advanceTimersByTime(10);
    expect(net.last.headers.get('last-event-id')).toBe('8');
    expect(net.last.headers.get('accept')).toBe('text/event-stream');
    stream.close();
  });

  it('QQ-06: 利用者の Last-Event-ID は Headers が正規化した値を初期値にし、送るときは UTF-8 → latin1 にする', async () => {
    const { stream, messages } = await openStream({ retryMs: 1, headers: { 'Last-Event-ID': ' caf\u00e9 ' } });
    expect(net.requests[0]?.headers.get('last-event-id')).toBe(latin1OfUtf8('caf\u00e9'));
    net.last.send('data: a\n\n');
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'a', id: 'caf\u00e9' }]);
    stream.close();
  });

  it('QQ-07: 空白だけの id は「空でない」ので送るが、Headers が空白を取り除いて空の値になる', async () => {
    const { stream, messages } = await openStream({ retryMs: 1 });
    net.last.send('id:   \ndata: a\n\n');
    net.last.end();
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'a', id: '  ' }]);
    vi.advanceTimersByTime(1);
    expect(net.last.headers.has('last-event-id')).toBe(true);
    expect(net.last.headers.get('last-event-id')).toBe('');
    stream.close();
  });

  it('B-12: 利用者が Accept も Last-Event-ID も指定しないとき(成立側)', () => {
    const { stream } = start();
    expect(net.last.headers.get('accept')).toBe('text/event-stream');
    expect(net.last.headers.has('last-event-id')).toBe(false);
    expect((net.last.init as RequestInit & { cache?: string }).cache).toBe('no-store');
    expect(net.last.init.redirect).toBe('follow');
    expect(net.last.init.method).toBe('GET');
    stream.close();
  });

  it('B-13a: 応答待ちで close() すると fetch は中止され、error は配信しない', async () => {
    const { stream, log } = start();
    const req = net.last;
    stream.close();
    expect(req.signal.aborted).toBe(true);
    await settle();
    expect(req.phase).toBe('aborted');
    expect(log).toEqual(['close@closed']);
  });

  it('B-13b: ネットワークエラーは error(network) を配信して再接続する', async () => {
    const cause = new TypeError('fetch failed');
    const { stream, log, errors } = start({ retryMs: 50 });
    net.last.networkError(cause);
    await settle();
    expect(log).toEqual(['error:network@connecting']);
    expect(errors[0]?.cause).toBe(cause);
    vi.advanceTimersByTime(50);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-13c: どんな id を受け取っても要求ヘッダーを組み立てられる(到達不能の確認)', async () => {
    const { stream } = await openStream({ retryMs: 1 });
    // 孤立サロゲート、制御文字、latin1 の上位、絵文字、前後の空白
    net.last.send('id: \uD800x\u0001\u00ff😀 \t\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    expect(net.last.headers.get('last-event-id')).toBe(latin1OfUtf8('\uD800x\u0001\u00ff😀 \t').trim());
    stream.close();
  });

  it('B-14: 応答が届いた直後(処理前)に close() すると、応答を捨てて本文を cancel し、open を配信しない', async () => {
    const { stream, log } = start();
    const req = net.last;
    req.respond();
    stream.close();
    await settle();
    expect(log).toEqual(['close@closed']);
    expect(req.phase).not.toBe('streaming');
    expect(net.active).toBe(0);
  });

  it('B-14x: fetch は自分の C-REQ でしか決着しない(再接続を繰り返しても同時の要求は 1 つ以下)', async () => {
    const { stream } = start({ retryMs: 1 });
    for (let i = 0; i < 20; i++) {
      if (i % 2 === 0) net.last.networkError();
      else {
        net.last.respond();
        await settle();
        net.last.end();
      }
      await settle();
      vi.advanceTimersByTime(1);
    }
    expect(net.maxActive).toBe(1);
    stream.close();
  });

  it('B-15a: 200 以外(5xx、408、429 を除く)は接続の失敗: error → close、再接続しない', async () => {
    for (const status of [201, 204, 205, 301, 304, 400, 401, 403, 404, 410]) {
      const { stream, log, errors } = start({ retryMs: 1 });
      const req = net.last;
      req.respond(status, 'text/event-stream');
      await settle();
      expect(stream.readyState).toBe('closed');
      expect(log).toEqual([`error:http-status:${status}@closed`, 'close@closed']);
      expect(errors[0]?.status).toBe(status);
      expect(req.phase).not.toBe('streaming'); // QQ-04: 本文は捨てる
    }
    const before = net.requests.length;
    vi.advanceTimersByTime(1000);
    expect(net.requests).toHaveLength(before);
  });

  it('B-15b: 5xx、408、429 は error(http-status) を配信して再接続する(QQ-04: 本文は捨てる)', async () => {
    for (const status of [500, 502, 503, 599, 408, 429]) {
      const { stream, log } = start({ retryMs: 5 });
      const req = net.last;
      req.respond(status, 'text/plain');
      await settle();
      expect(log).toEqual([`error:http-status:${status}@connecting`]);
      expect(req.bodyCancelled).toBe(true);
      const before = net.requests.length;
      vi.advanceTimersByTime(5);
      expect(net.requests).toHaveLength(before + 1);
      stream.close();
    }
  });

  it('B-16: Content-Type がなければ接続の失敗', async () => {
    const { stream, log } = start();
    net.last.respond(200, null);
    await settle();
    expect(stream.readyState).toBe('closed');
    expect(log).toEqual(['error:content-type@closed', 'close@closed']);
  });

  it('B-17: essence が text/event-stream でなければ失敗、そうであれば(大文字小文字・パラメータ違いも)成功', async () => {
    for (const ct of ['text/plain', 'application/json', 'text/event-streamx', 'text/event-stream x', 'invalid', '', '\u00a0text/event-stream']) {
      const { log } = start();
      net.last.respond(200, ct);
      await settle();
      expect(log).toEqual(['error:content-type@closed', 'close@closed']);
    }
    for (const ct of ['text/event-stream', 'TEXT/Event-Stream', 'text/event-stream; charset=latin1', ' text/event-stream ;x=y']) {
      const { stream, log } = start();
      net.last.respond(200, ct);
      await settle();
      expect(log).toEqual(['open@open']);
      stream.close();
    }
  });

  it('QQ-08: カンマで並んだ複数の Content-Type は 1 つの値として扱い、essence が合わないので失敗にする', async () => {
    const { log } = start();
    net.last.respond(200, 'text/event-stream, text/plain');
    await settle();
    expect(log).toEqual(['error:content-type@closed', 'close@closed']);
  });

  it('B-19: open リスナーの中で close() すると、読み取りを始めず本文を捨てる', async () => {
    const stream = createEventStream(URL_OK);
    const { log } = record(stream);
    stream.on('open', () => stream.close());
    const req = net.last;
    req.respond();
    await settle();
    expect(log).toEqual(['open@open', 'close@closed']);
    expect(req.phase).toBe('aborted');
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.3 本文の読み取り', () => {
  it('B-20a: EOF は error(stream-end) を配信して再接続する', async () => {
    const { stream, log } = await openStream({ retryMs: 7 });
    net.last.end();
    await settle();
    expect(log).toEqual(['open@open', 'error:stream-end@connecting']);
    vi.advanceTimersByTime(6);
    expect(net.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-20b: OPEN で close() すると読み取りは中止され、error は配信しない', async () => {
    const { stream, log } = await openStream();
    const req = net.last;
    stream.close();
    await settle();
    expect(req.phase).toBe('aborted');
    expect(log).toEqual(['open@open', 'close@closed']);
  });

  it('B-20c: 読み取りエラーは error(stream-error) を配信して再接続する', async () => {
    const cause = new TypeError('terminated');
    const { stream, log, errors } = await openStream({ retryMs: 3 });
    net.last.bodyError(cause);
    await settle();
    expect(log).toEqual(['open@open', 'error:stream-error@connecting']);
    expect(errors[0]?.cause).toBe(cause);
    vi.advanceTimersByTime(3);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-21: チャンクが届いた直後(処理前)に close() すると、そのチャンクは配信しない', async () => {
    const { stream, log } = await openStream();
    net.last.send('data: late\n\n');
    stream.close();
    await settle();
    expect(log).toEqual(['open@open', 'close@closed']);
  });

  it('B-21x: リーダーは自分の OPEN でしか動かない(EOF と再接続を挟んでも前の接続の値は届かない)', async () => {
    const { stream, log } = await openStream({ retryMs: 1 });
    const first = net.last;
    first.send('data: 1\n\n');
    first.end();
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond();
    await settle();
    expect(() => first.send('data: ghost\n\n')).toThrow(); // 前の接続はもう終わっている
    net.last.send('data: 2\n\n');
    await settle();
    expect(log).toEqual(['open@open', msg('message', '1'), 'error:stream-end@connecting', 'open@open', msg('message', '2')]);
    stream.close();
  });

  it('B-22: 本文のチャンクは Uint8Array として扱える(多バイト文字の分割を含む)', async () => {
    const { stream, messages } = await openStream();
    const bytes = new TextEncoder().encode('data: 日本\n\n');
    for (const b of bytes) net.last.send(new Uint8Array([b]));
    await settle();
    expect(messages).toEqual([{ event: 'message', data: '日本' }]);
    stream.close();
  });

  it('B-23/B-24: 接続ごとに復号器と BOM の判定を作り直す', async () => {
    const { stream, messages } = await openStream({ retryMs: 1 });
    net.last.send(new Uint8Array([0xe6])); // 多バイト文字の途中で EOF
    net.last.end();
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond();
    await settle();
    net.last.send('\uFEFFdata: ok\n\n');
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'ok' }]);
    stream.close();
  });

  it('B-25/B-26: チャンクの境界に CR LF があっても余分な配信はない(本体経由)', async () => {
    const { stream, messages } = await openStream();
    net.last.send('data: a\r');
    await settle();
    net.last.send('\n\r');
    await settle();
    net.last.send('\n');
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'a' }]);
    stream.close();
  });

  it('B-27/B-28: EOF で終わっていない行とブロックを捨て、その id は Last-Event-ID に使わない', async () => {
    const { stream, messages } = await openStream({ retryMs: 1 });
    net.last.send('id: 1\ndata: a\n\nid: 2\ndata: b\nid: 3');
    net.last.end();
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'a', id: '1' }]);
    vi.advanceTimersByTime(1);
    expect(net.last.headers.get('last-event-id')).toBe('1');
    stream.close();
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.4〜1.5 本体経由の解釈と配信', () => {
  it('B-30/B-31/B-32/B-33/B-34: 行の解釈が本体経由でも成り立つ', async () => {
    const { stream, messages } = await openStream();
    net.last.send(': comment\nData: no\ndata:x:y\ndata\ndata:  z\n\n');
    await settle();
    expect(messages).toEqual([{ event: 'message', data: 'x:y\n\n z' }]);
    stream.close();
  });

  it('B-35: U+0000 を含む id は無視する(本体経由)', async () => {
    const { stream, messages } = await openStream();
    net.last.send('id: 1\ndata: a\n\nid: x\u0000\ndata: b\n\n');
    await settle();
    expect(messages.map((m) => m.id)).toEqual(['1', '1']);
    stream.close();
  });

  it('B-36: 不正な retry は無視し、再接続間隔は変わらない', async () => {
    const { stream } = await openStream({ retryMs: 20 });
    net.last.send('retry: -5\nretry: 1.5\nretry: x\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(19);
    expect(net.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-37: 2147483647 を超える retry は 2147483647 に切り詰める(1 ms にならない)', async () => {
    const { stream } = await openStream({ retryMs: 1 });
    net.last.send('retry: 99999999999\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(2147483646);
    expect(net.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-40: data のないブロックは message を配信しないが、Last-Event-ID は更新する', async () => {
    const { stream, messages } = await openStream({ retryMs: 1 });
    net.last.send('id: 5\nevent: e\n\n');
    net.last.end();
    await settle();
    expect(messages).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(net.last.headers.get('last-event-id')).toBe('5');
    stream.close();
  });

  it('B-41/B-42: data の末尾の LF を 1 つ取り除き、イベント型の既定は message', async () => {
    const { stream, messages } = await openStream();
    net.last.send('data\n\nevent: t\ndata: a\ndata: b\n\n');
    await settle();
    expect(messages).toEqual([
      { event: 'message', data: '' },
      { event: 't', data: 'a\nb' },
    ]);
    stream.close();
  });

  it('B-43: 「最後のイベント ID」が空なら id プロパティを持たず、空でなければ持つ', async () => {
    const { stream, messages } = await openStream();
    net.last.send('data: a\n\nid: 1\ndata: b\n\nid\ndata: c\n\n');
    await settle();
    expect(messages).toEqual([
      { event: 'message', data: 'a' },
      { event: 'message', data: 'b', id: '1' },
      { event: 'message', data: 'c' },
    ]);
    expect('id' in (messages[0] ?? {})).toBe(false);
    expect('id' in (messages[2] ?? {})).toBe(false);
    stream.close();
  });

  it('B-44: message リスナーの中で close() すると、同じチャンクの残りは配信しない', async () => {
    const stream = createEventStream(URL_OK);
    const { log } = record(stream);
    stream.on('message', (m) => {
      if (m.data === '2') stream.close();
    });
    net.last.respond();
    await settle();
    net.last.send('data: 1\n\ndata: 2\n\ndata: 3\n\nretry: 1\n');
    await settle();
    expect(log).toEqual(['open@open', msg('message', '1'), msg('message', '2'), 'close@closed']);
  });

  it('B-44x: 解析は OPEN の中でしか動かない(配信中の readyState は常に open)', async () => {
    const stream = createEventStream(URL_OK);
    const states: string[] = [];
    stream.on('message', () => states.push(stream.readyState));
    net.last.respond();
    await settle();
    net.last.send('data: 1\n\ndata: 2\n\n');
    net.last.end();
    await settle();
    expect(states).toEqual(['open', 'open']);
    stream.close();
  });

  it('B-45: 再接続のあとも「最後のイベント ID」を引き継ぐ(id のない最初のイベントも前の id を持つ)', async () => {
    const { stream, messages } = await openStream({ retryMs: 1 });
    net.last.send('id: 7\ndata: a\n\n');
    net.last.end();
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond();
    await settle();
    net.last.send('data: b\n\n');
    net.last.end();
    await settle();
    expect(messages).toEqual([
      { event: 'message', data: 'a', id: '7' },
      { event: 'message', data: 'b', id: '7' },
    ]);
    vi.advanceTimersByTime(1);
    expect(net.last.headers.get('last-event-id')).toBe('7');
    stream.close();
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.6 再接続', () => {
  it('B-50: EOF と同時に閉じられたら(CLOSED)再接続の手順に入らない', async () => {
    const { stream, log } = await openStream({ retryMs: 1 });
    net.last.end();
    stream.close();
    await settle();
    vi.advanceTimersByTime(100);
    expect(log).toEqual(['open@open', 'close@closed']);
    expect(net.requests).toHaveLength(1);
  });

  it('B-51: error リスナーの中で close() すると、タイマーを置かない(QQ-03)', async () => {
    const stream = createEventStream(URL_OK, { retryMs: 1 });
    const { log } = record(stream);
    stream.on('error', () => stream.close());
    net.last.networkError();
    await settle();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(100);
    expect(net.requests).toHaveLength(1);
    expect(log).toEqual(['error:network@connecting', 'close@closed']);
  });

  it('B-52: タイマーが発火すると C-REQ にして要求を送る。C-WAIT で閉じればタイマーは発火しない', async () => {
    const a = await toWaiting({ retryMs: 10 });
    vi.advanceTimersByTime(10);
    expect(net.requests).toHaveLength(2);
    expect(a.stream.readyState).toBe('connecting');
    a.stream.close();

    const b = await toWaiting({ retryMs: 10 });
    const before = net.requests.length;
    b.stream.close();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(net.requests).toHaveLength(before);
  });

  it('B-52x: タイマーは C-WAIT の間にしか存在しない', async () => {
    const { stream } = start({ retryMs: 10 });
    expect(vi.getTimerCount()).toBe(0); // C-REQ
    net.last.respond();
    await settle();
    expect(vi.getTimerCount()).toBe(0); // OPEN
    net.last.end();
    await settle();
    expect(vi.getTimerCount()).toBe(1); // C-WAIT
    vi.advanceTimersByTime(10);
    expect(vi.getTimerCount()).toBe(0); // C-REQ
    stream.close();
  });

  it('B-53: 再接続の回数に上限はない(連続 100 回の失敗のあとも再接続する)', async () => {
    const { stream, errors } = start({ retryMs: 1 });
    for (let i = 0; i < 100; i++) {
      net.last.networkError();
      await settle(2);
      vi.advanceTimersByTime(1);
    }
    expect(errors).toHaveLength(100);
    expect(net.requests).toHaveLength(101);
    expect(stream.readyState).toBe('connecting');
    stream.close();
  });

  it('B-54: 再接続の待ちは有限で、上限 2147483647 ms のときもその時間だけ待つ', async () => {
    const { stream } = await toWaiting({ retryMs: 2147483647 });
    vi.advanceTimersByTime(2147483646);
    expect(net.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    stream.close();
  });

  it('B-55: 部品は応答ヘッダーの待ちに独自のタイムアウトを置かない(実行環境に任せる)', async () => {
    const { stream, log } = start();
    vi.advanceTimersByTime(10 * 60 * 1000);
    await settle();
    expect(log).toEqual([]);
    expect(stream.readyState).toBe('connecting');
    expect(vi.getTimerCount()).toBe(0);
    stream.close();
  });

  it('B-56: 部品は本文の無通信に独自のタイムアウトを置かない(実行環境に任せる)', async () => {
    const { stream, log } = await openStream();
    vi.advanceTimersByTime(10 * 60 * 1000);
    await settle();
    expect(log).toEqual(['open@open']);
    expect(stream.readyState).toBe('open');
    expect(vi.getTimerCount()).toBe(0);
    stream.close();
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.7 終了', () => {
  it('B-60: close() を何度呼んでも close は 1 回だけ', async () => {
    const { stream, log } = start();
    stream.close();
    stream.close();
    await settle();
    stream.close();
    await settle();
    expect(log).toEqual(['close@closed']);
  });

  it('B-61: 各状態での close() の後始末(C-REQ: fetch 中止、C-WAIT: タイマー解除、OPEN: 読み取り中止)', async () => {
    const a = start();
    const reqA = net.last;
    a.stream.close();
    expect(reqA.signal.aborted).toBe(true);

    const b = await toWaiting();
    expect(vi.getTimerCount()).toBe(1);
    b.stream.close();
    expect(vi.getTimerCount()).toBe(0);

    const c = await openStream();
    const reqC = net.last;
    c.stream.close();
    expect(reqC.signal.aborted).toBe(true);
    await settle();
    expect(reqC.phase).toBe('aborted');
  });

  it('B-62: 中止した本文の cancel が reject しても、何も配信せず未処理の reject も残さない', async () => {
    const stream = createEventStream(URL_OK);
    const { log } = record(stream);
    stream.on('open', () => stream.close()); // 本文は中止でエラーになっており、cancel は reject する
    net.last.respond();
    await settle();
    expect(log).toEqual(['open@open', 'close@closed']);
  });

  it('B-63: close はどの経路でもちょうど 1 回(close()、signal、失敗)、close() の時点ではまだ届かない', async () => {
    const a = start();
    a.stream.close();
    expect(a.log).toEqual([]);
    await settle();
    expect(a.log).toEqual(['close@closed']);

    const ac = new AbortController();
    const b = start({ signal: ac.signal });
    ac.abort();
    b.stream.close();
    await settle();
    expect(b.log).toEqual(['close@closed']);

    const c = start();
    net.last.respond(404);
    await settle();
    c.stream.close();
    await settle();
    expect(c.log).toEqual(['error:http-status:404@closed', 'close@closed']);
  });

  it('B-64: signal の中止は close() と同じ。閉じたあとの中止は何もしない', async () => {
    const ac = new AbortController();
    const { stream, log } = await openStream({ signal: ac.signal });
    const req = net.last;
    ac.abort();
    expect(stream.readyState).toBe('closed');
    expect(req.signal.aborted).toBe(true);
    await settle();
    expect(log).toEqual(['open@open', 'close@closed']);

    const ac2 = new AbortController();
    const s2 = start({ signal: ac2.signal });
    s2.stream.close();
    ac2.abort();
    await settle();
    expect(s2.log).toEqual(['close@closed']);
  });

  it('B-65: signal の中止では error を配信しない', async () => {
    const ac = new AbortController();
    const { log } = start({ signal: ac.signal });
    ac.abort(new Error('reason'));
    await settle();
    expect(log).toEqual(['close@closed']);
  });

  it('QQ-05: CLOSED になったら signal の監視を外す', async () => {
    const ac = new AbortController();
    const removed = vi.spyOn(ac.signal, 'removeEventListener');
    const { stream } = start({ signal: ac.signal });
    stream.close();
    expect(removed).toHaveBeenCalledWith('abort', expect.any(Function));
    await settle();
  });

  it('B-66: 接続の失敗では error → close の順で、error の時点で readyState は closed', async () => {
    const { log } = start();
    net.last.respond(200, 'text/html');
    await settle();
    expect(log).toEqual(['error:content-type@closed', 'close@closed']);
  });
});

// ---------------------------------------------------------------------------
describe('ledger §1.8 リスナー', () => {
  it('B-70: リスナーがなくても error で例外を投げず、再接続を続ける', async () => {
    const stream = createEventStream(URL_OK, { retryMs: 1 });
    net.last.networkError();
    await settle();
    vi.advanceTimersByTime(1);
    expect(net.requests).toHaveLength(2);
    stream.close();
    await settle();
  });

  it('B-70: 複数のリスナーは登録順に呼ぶ(成立側)', async () => {
    const stream = createEventStream(URL_OK);
    const order: number[] = [];
    stream.on('open', () => order.push(1));
    stream.on('open', () => order.push(2));
    stream.on('open', () => order.push(3));
    net.last.respond();
    await settle();
    expect(order).toEqual([1, 2, 3]);
    stream.close();
  });

  it('B-72: 4 つ以外の type は TypeError', () => {
    const { stream } = start();
    for (const bad of ['opened', 'Message', '', 1, undefined]) {
      expect(() => stream.on(bad as 'open', () => {})).toThrow(TypeError);
    }
    stream.close();
  });

  it('B-73: 関数でない listener は TypeError', () => {
    const { stream } = start();
    for (const bad of [null, undefined, 'f', {}, { handleEvent() {} }]) {
      expect(() => stream.on('open', bad as unknown as () => void)).toThrow(TypeError);
    }
    stream.close();
  });

  it('B-74: 同じ関数を同じ type に二重に登録しても 1 回だけ呼ぶ(別の type なら別に登録できる)', async () => {
    const stream = createEventStream(URL_OK);
    const calls: string[] = [];
    const fn = () => calls.push(stream.readyState);
    stream.on('open', fn);
    stream.on('open', fn);
    stream.on('close', fn);
    net.last.respond();
    await settle();
    stream.close();
    await settle();
    expect(calls).toEqual(['open', 'closed']);
  });

  it('B-75: 配信中に登録したリスナーは、その配信では呼ばない', async () => {
    const stream = createEventStream(URL_OK);
    const calls: string[] = [];
    stream.on('message', (m) => {
      calls.push(`first:${m.data}`);
      stream.on('message', (m2) => calls.push(`late:${m2.data}`));
    });
    net.last.respond();
    await settle();
    net.last.send('data: 1\n\n');
    await settle();
    net.last.send('data: 2\n\n');
    await settle();
    expect(calls).toEqual(['first:1', 'first:2', 'late:2']);
    stream.close();
  });

  it('B-76: err は Error のインスタンスで、kind(と status、cause)を持つ', async () => {
    const seen: Array<Record<string, unknown>> = [];
    const s = createEventStream(URL_OK, { retryMs: 1 });
    s.on('error', (e) => {
      expect(e).toBeInstanceOf(Error);
      seen.push({ kind: e.kind, status: e.status, hasCause: 'cause' in e, name: e.name });
    });
    net.last.networkError(); // network
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond(503); // http-status(再接続)
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond();
    await settle();
    net.last.end(); // stream-end
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond();
    await settle();
    net.last.bodyError(); // stream-error
    await settle();
    vi.advanceTimersByTime(1);
    net.last.respond(200, 'text/plain'); // content-type(失敗)
    await settle();
    expect(seen).toEqual([
      { kind: 'network', status: undefined, hasCause: true, name: 'EventStreamError' },
      { kind: 'http-status', status: 503, hasCause: false, name: 'EventStreamError' },
      { kind: 'stream-end', status: undefined, hasCause: false, name: 'EventStreamError' },
      { kind: 'stream-error', status: undefined, hasCause: true, name: 'EventStreamError' },
      { kind: 'content-type', status: undefined, hasCause: false, name: 'EventStreamError' },
    ]);
  });
});
