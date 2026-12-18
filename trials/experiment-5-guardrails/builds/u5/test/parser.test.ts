import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventStreamParser, MAX_TIMER_MS, type ParsedEvent } from '../src/parser.js';
import { InvariantError, assert as invariant, assertNever, unreachable } from '../src/assert.js';

type Chunk = string | Uint8Array | readonly number[];

interface Dispatch {
  readonly id: string | null;
  readonly event: ParsedEvent | null;
}

const encoder = new TextEncoder();

function toBytes(chunk: Chunk): Uint8Array {
  if (typeof chunk === 'string') return encoder.encode(chunk);
  if (chunk instanceof Uint8Array) return chunk;
  return Uint8Array.from(chunk);
}

function parse(chunks: readonly Chunk[], options: { initialId?: string | null; end?: boolean; activeFor?: number } = {}) {
  const dispatches: Dispatch[] = [];
  const retries: number[] = [];
  const parser = new EventStreamParser(
    {
      dispatch: (id, event) => dispatches.push({ id, event }),
      retry: (ms) => retries.push(ms),
      isActive: () => options.activeFor === undefined || dispatches.length < options.activeFor,
    },
    options.initialId ?? null,
  );
  for (const chunk of chunks) parser.push(toBytes(chunk));
  if (options.end === true) parser.end();
  const events = dispatches.flatMap((d) => (d.event === null ? [] : [d.event]));
  return { dispatches, retries, events, parser };
}

function datas(chunks: readonly Chunk[]): string[] {
  return parse(chunks).events.map((e) => e.data);
}

// 1.4 受信

test('B-27 長さ 0 のチャンクは何も起こさない(CR の後に来ても CRLF の判定を壊さない)', () => {
  const r = parse(['data: a\r', new Uint8Array(0), '\n\n']);
  assert.equal(r.dispatches.length, 1);
  assert.deepEqual(r.events, [{ type: 'message', data: 'a' }]);
  assert.deepEqual(parse([new Uint8Array(0)]).dispatches, []);
});

// 1.5 復号と行の切り出し

test('B-28 不正な UTF-8 は U+FFFD に置き換える', () => {
  assert.deepEqual(datas([[0x64, 0x61, 0x74, 0x61, 0x3a, 0x20, 0xff, 0x61, 0x0a, 0x0a]]), ['\uFFFDa']);
});

test('B-29 チャンクの境目で分かれたマルチバイト文字を正しく復号する', () => {
  // 'あ' = E3 81 82
  assert.deepEqual(datas(['data: ', [0xe3], [0x81], [0x82, 0x0a], '\n']), ['あ']);
});

test('B-30a 本文の先頭の BOM を取り除く。BOM がなければそのまま', () => {
  assert.deepEqual(datas([[0xef, 0xbb, 0xbf], 'data: a\n\n']), ['a']);
  assert.deepEqual(datas([[0xef, 0xbb], [0xbf, 0x64], 'ata: a\n\n']), ['a']);
  assert.deepEqual(datas(['data: a\n\n']), ['a']);
});

test('B-30b BOM は 1 つだけ取り除き、2 つ目と先頭以外の U+FEFF は残す', () => {
  // 2 つ目の BOM が名前に付くので、"\uFEFFdata" は未知の名前として無視される
  assert.deepEqual(datas([[0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf], 'data: a\n\n']), []);
  assert.deepEqual(datas(['data: \uFEFFa\n\n']), ['\uFEFFa']);
});

test('B-30c 接続ごとの新しい解析器は、また先頭の BOM を 1 つ取り除く', () => {
  assert.deepEqual(datas([[0xef, 0xbb, 0xbf], 'data: 1\n\n']), ['1']);
  assert.deepEqual(datas([[0xef, 0xbb, 0xbf], 'data: 2\n\n']), ['2']);
});

test('B-31a 行の途中で終わったチャンクは次とつなげる', () => {
  assert.deepEqual(datas(['da', 'ta: hel', 'lo\n', '\n']), ['hello']);
});

test('B-31b 末尾の CR と次の先頭の LF は 1 つの行末。余分な空行を作らない', () => {
  const r = parse(['data: a\r', '\ndata: b\r', '\n\r', '\n']);
  assert.equal(r.dispatches.length, 1);
  assert.deepEqual(r.events, [{ type: 'message', data: 'a\nb' }]);
});

test('B-31b 否定側: 末尾の CR の次が LF でなければ、CR だけで行末', () => {
  const r = parse(['data: a\r', 'data: b\r\r']);
  assert.deepEqual(r.events, [{ type: 'message', data: 'a\nb' }]);
});

test('B-32 CRLF、LF、CR のどれも 1 つの行末', () => {
  assert.deepEqual(datas(['data: a\r\ndata: b\rdata: c\n\n']), ['a\nb\nc']);
  assert.deepEqual(datas(['data: a\r\r']), ['a']);
  assert.deepEqual(datas(['data: a\r\n\r\n']), ['a']);
});

test('B-33a 行の長さに上限を置かない(1MiB の行を 1000 個のチャンクで受け取る)', () => {
  const piece = 'x'.repeat(1024);
  const chunks: string[] = ['data: '];
  for (let i = 0; i < 1024; i += 1) chunks.push(piece);
  chunks.push('\n\n');
  const r = parse(chunks);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0]?.data.length, 1024 * 1024);
});

test('B-33b data バッファの長さに上限を置かない(2 万行の data)', () => {
  const r = parse(['data: abc\n'.repeat(20000), '\n']);
  assert.equal(r.events[0]?.data.length, 20000 * 4 - 1);
});

test('B-34a 本文の終わりで、行末のない行は捨てる', () => {
  const r = parse(['data: a\n\ndata: b'], { end: true });
  assert.deepEqual(r.events.map((e) => e.data), ['a']);
});

test('B-34b 本文の終わりで、空行で閉じられていないフィールドは捨て、id も確定しない', () => {
  const r = parse(['id: 1\ndata: a\n\ndata: x\nid: 5\nretry: 10\n'], { end: true });
  assert.deepEqual(r.events.map((e) => e.data), ['a']);
  assert.deepEqual(r.dispatches.map((d) => d.id), ['1']);
  // retry は配信を待たずに反映済み(B-47)
  assert.deepEqual(r.retries, [10]);
});

test('B-34c 本文の終わりで、復号の途中のバイトは捨てる', () => {
  const r = parse(['data: a\n\ndata: ', [0xe3, 0x81]], { end: true });
  assert.deepEqual(r.events.map((e) => e.data), ['a']);
  assert.throws(() => r.parser.push(toBytes('x')), InvariantError, '終わりの後のチャンクは到達不能');
});

// 1.6 行の解釈とフィールド

test('B-35 空行で配信する。空でない行は配信しない', () => {
  assert.equal(parse(['data: a\n']).dispatches.length, 0);
  assert.equal(parse(['data: a\n\n']).dispatches.length, 1);
});

test('B-36 ":" で始まる行はコメントとして無視する', () => {
  assert.deepEqual(datas([': comment\ndata: a\n:\n\n']), ['a']);
  const r = parse([': only comment\n\n']);
  assert.deepEqual(r.events, []);
});

test('B-37 ":" を含まない行は、行全体が名前で値は空', () => {
  assert.deepEqual(datas(['data\n\n']), ['']);
  const r = parse(['event\ndata: a\n\n']);
  assert.deepEqual(r.events, [{ type: 'message', data: 'a' }]);
});

test('B-38a 値の先頭が U+0020 でなければそのまま(タブも残す)', () => {
  assert.deepEqual(datas(['data:a\ndata:\tb\n\n']), ['a\n\tb']);
});

test('B-38b 値の先頭の U+0020 は 1 つだけ取り除く', () => {
  assert.deepEqual(datas(['data:  a\n\n']), [' a']);
  assert.deepEqual(datas(['data: \n\n']), ['']);
});

test('B-39 大文字小文字の違い、空白付き、未知の名前は無視する', () => {
  const r = parse(['Data: x\n data: y\nfoo: z\nEVENT: e\nID: 9\n\n']);
  assert.deepEqual(r.events, []);
  assert.deepEqual(r.dispatches, [{ id: null, event: null }]);
});

test('B-40a event の値が空なら、配信のとき "message"', () => {
  assert.deepEqual(parse(['event:\ndata: a\n\n']).events, [{ type: 'message', data: 'a' }]);
  assert.deepEqual(parse(['event: x\nevent:\ndata: a\n\n']).events, [{ type: 'message', data: 'a' }]);
});

test('B-40b event が 2 つ以上なら後の値', () => {
  assert.deepEqual(parse(['event: a\nevent: b\ndata: x\n\n']).events, [{ type: 'b', data: 'x' }]);
});

test('B-41a data の値が空なら LF だけを足す', () => {
  assert.deepEqual(datas(['data:\n\n']), ['']);
  assert.deepEqual(datas(['data\ndata\n\n']), ['\n']);
});

test('B-41b data が 2 つ以上なら LF でつなぐ', () => {
  assert.deepEqual(datas(['data: a\ndata: b\ndata: c\n\n']), ['a\nb\nc']);
});

test('B-42 U+0000 を含む id は無視する', () => {
  const r = parse(['id: 1\ndata: a\n\nid: a\u0000b\ndata: x\n\n']);
  assert.deepEqual(r.dispatches.map((d) => d.id), ['1', '1']);
});

test('B-43 空の id は last event ID を空にする(リセット)', () => {
  const r = parse(['id: 1\ndata: a\n\nid:\ndata: b\n\nid\ndata: c\n\n']);
  assert.deepEqual(r.dispatches.map((d) => d.id), ['1', '', '']);
});

test('B-44a retry の値が数字以外を含むなら無視する', () => {
  for (const value of ['+1', '-1', '1.5', ' 1', '1 ', '１', '1e3', '0x10', 'abc']) {
    assert.deepEqual(parse([`retry: ${value}\n`]).retries, [], value);
  }
  assert.deepEqual(parse(['retry: 007\n']).retries, [7]);
});

test('B-44b retry の値が空なら無視する', () => {
  assert.deepEqual(parse(['retry:\nretry\nretry: \n']).retries, []);
});

test('B-45 retry が 2147483647 を超えたら 2147483647 にする', () => {
  assert.deepEqual(parse(['retry: 2147483647\n']).retries, [MAX_TIMER_MS]);
  assert.deepEqual(parse(['retry: 2147483648\n']).retries, [MAX_TIMER_MS]);
  assert.deepEqual(parse([`retry: ${'9'.repeat(400)}\n`]).retries, [MAX_TIMER_MS]);
  assert.deepEqual(parse(['retry: 2147483646\n']).retries, [2147483646]);
});

test('B-46 retry: 0 は 0ms として反映する', () => {
  assert.deepEqual(parse(['retry: 0\n']).retries, [0]);
});

test('B-47 retry は空行を待たずに反映する', () => {
  const r = parse(['retry: 50\n']);
  assert.deepEqual(r.retries, [50]);
  assert.equal(r.dispatches.length, 0);
});

// 1.7 配信

test('B-48 data が空なら配信しないが、last event ID は更新する', () => {
  const r = parse(['event: x\nid: 7\n\n\n']);
  assert.deepEqual(r.events, []);
  assert.deepEqual(r.dispatches, [
    { id: '7', event: null },
    { id: '7', event: null },
  ]);
  // event type のバッファは空に戻っている
  assert.deepEqual(parse(['event: x\n\ndata: a\n\n']).events, [{ type: 'message', data: 'a' }]);
});

test('B-49 data の末尾の LF は 1 つだけ取り除く(末尾が LF でないことは起きない)', () => {
  assert.deepEqual(datas(['data: a\ndata:\n\n']), ['a\n']);
  assert.throws(() => invariant(false, 'B-49'), InvariantError);
  assert.throws(() => unreachable('x'), InvariantError);
  assert.throws(() => assertNever(undefined as never, 'x'), InvariantError);
});

test('B-50 event type が空なら "message"、空でなければその値', () => {
  assert.deepEqual(parse(['data: a\n\n']).events, [{ type: 'message', data: 'a' }]);
  assert.deepEqual(parse(['event: update\ndata: a\n\n']).events, [{ type: 'update', data: 'a' }]);
});

test('B-53 解析器: isActive が false になったら残りの行を解釈しない', () => {
  const r = parse(['data: 1\n\ndata: 2\n\nretry: 5\n'], { activeFor: 1 });
  assert.deepEqual(r.events.map((e) => e.data), ['1']);
  assert.deepEqual(r.retries, []);
});

test('SPEC-57 解析器: 初期の last event ID を引き継ぐ', () => {
  const r = parse(['data: a\n\n'], { initialId: '41' });
  assert.deepEqual(r.dispatches.map((d) => d.id), ['41']);
});
