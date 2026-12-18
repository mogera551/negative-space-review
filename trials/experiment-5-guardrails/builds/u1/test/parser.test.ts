/**
 * 台帳の解析部の行(ledger §1.3〜1.5)を、解析器単体で確かめる。
 * テスト名の先頭の B-xx が台帳の行に対応する(test/ledger-coverage.test.ts が照合する)。
 */
import { describe, expect, it } from 'vitest';
import { EventStreamParser, MAX_RETRY_MS, type ParserItem } from '../src/parser.js';

const enc = new TextEncoder();

function parse(chunks: ReadonlyArray<string | Uint8Array>, initialId = ''): ParserItem[] {
  const p = new EventStreamParser(initialId);
  return chunks.flatMap((c) => p.feed(typeof c === 'string' ? enc.encode(c) : c));
}

function messages(items: ParserItem[]): Array<{ event: string; data: string }> {
  return items.flatMap((i) => (i.kind === 'dispatch' && i.message !== null ? [i.message] : []));
}

function lastId(items: ParserItem[], initial = ''): string {
  return items.reduce((id, i) => (i.kind === 'dispatch' ? i.lastEventId : id), initial);
}

describe('解析器: 本文の復号と行の分割(ledger §1.3)', () => {
  it('B-23: 不正な UTF-8 は U+FFFD になり、例外を投げない', () => {
    const bytes = new Uint8Array([...enc.encode('data: '), 0xff, 0xc3, ...enc.encode('\n\n')]);
    expect(() => parse([bytes])).not.toThrow();
    expect(messages(parse([bytes]))).toEqual([{ event: 'message', data: '\uFFFD\uFFFD' }]);
  });

  it('B-24: 先頭の BOM を 1 つだけ取り除く(成立側)', () => {
    expect(messages(parse(['\uFEFFdata: a\n\n']))).toEqual([{ event: 'message', data: 'a' }]);
  });

  it('B-24: 先頭が BOM でなければそのまま(否定側)、2 つ目の BOM は残る', () => {
    expect(messages(parse(['data: a\n\n']))).toEqual([{ event: 'message', data: 'a' }]);
    // 2 つ目の BOM はフィールド名の一部になり、不明な名前として無視される。
    expect(messages(parse(['\uFEFF\uFEFFdata: a\n\n']))).toEqual([]);
    // 途中の BOM も残る(値の一部)。
    expect(messages(parse(['data: \uFEFFa\n\n']))).toEqual([{ event: 'message', data: '\uFEFFa' }]);
  });

  it('B-24: BOM のバイト列がチャンクをまたいでも、1 文字目が確定するまで判定を待つ', () => {
    const bom = enc.encode('\uFEFF');
    const items = parse([bom.slice(0, 1), bom.slice(1, 2), new Uint8Array([...bom.slice(2), ...enc.encode('data: x\n\n')])]);
    expect(messages(items)).toEqual([{ event: 'message', data: 'x' }]);
  });

  it('B-25: CR でチャンクが終わり LF で次が始まっても、行の終わりは 1 つ(成立側)', () => {
    // CR LF を分割しても、余分な空行(配信)は生まれない。
    const items = parse(['data: a\r', '\ndata: b\r', '\n\r', '\n']);
    expect(messages(items)).toEqual([{ event: 'message', data: 'a\nb' }]);
  });

  it('B-25: CR の直後でない LF は、それ自体が行の終わり(否定側)', () => {
    expect(messages(parse(['data: a\n\n', 'data: b\r\r']))).toEqual([
      { event: 'message', data: 'a' },
      { event: 'message', data: 'b' },
    ]);
  });

  it('B-26: CR、LF、CRLF のどれでも行が終わる。ほかの文字は行の一部(否定側)', () => {
    for (const eol of ['\n', '\r', '\r\n']) {
      expect(messages(parse([`data: a b${eol}${eol}`]))).toEqual([{ event: 'message', data: 'a b' }]);
    }
  });

  it('B-27: ストリームの終わりで、終わっていない行は捨てる', () => {
    const p = new EventStreamParser('');
    const items = p.feed(enc.encode('data: a\n\ndata: b'));
    p.end();
    expect(messages(items)).toEqual([{ event: 'message', data: 'a' }]);
  });

  it('B-28: ストリームの終わりで、配信していないブロックは捨て、ID も更新しない', () => {
    const p = new EventStreamParser('1');
    const items = p.feed(enc.encode('id: 9\ndata: x\n'));
    p.end();
    expect(items).toEqual([]);
    expect(lastId(items, '1')).toBe('1');
  });
});

describe('解析器: 行の解釈(ledger §1.4)', () => {
  it('B-30: 空行で配信する。空行でない行は配信しない(否定側)', () => {
    expect(parse(['data: a\n'])).toEqual([]);
    expect(messages(parse(['data: a\n\n']))).toEqual([{ event: 'message', data: 'a' }]);
  });

  it('B-31: ":" で始まる行はコメント。それ以外はフィールド(否定側)', () => {
    expect(messages(parse([': data: no\ndata: yes\n\n']))).toEqual([{ event: 'message', data: 'yes' }]);
  });

  it('B-31x: 1 文字だけの行でも line[0] は存在する(assert が成り立つ)', () => {
    expect(() => parse(['x\n:\nd\n\n'])).not.toThrow();
  });

  it('B-32: ":" を含めば最初の ":" で分け、含まなければ値は空', () => {
    expect(messages(parse(['data:a:b\n\n']))).toEqual([{ event: 'message', data: 'a:b' }]);
    expect(messages(parse(['data\n\n']))).toEqual([{ event: 'message', data: '' }]);
  });

  it('B-33: 値の先頭の空白は 1 つだけ取り除く。ほかの文字・タブ・空はそのまま', () => {
    expect(messages(parse(['data:  a\n\n']))).toEqual([{ event: 'message', data: ' a' }]);
    expect(messages(parse(['data:\ta\n\n']))).toEqual([{ event: 'message', data: '\ta' }]);
    expect(messages(parse(['data:\n\n']))).toEqual([{ event: 'message', data: '' }]);
  });

  it('B-34: event/data/id/retry 以外の名前(空、大文字違い、BOM 付き、未知)は無視する', () => {
    const items = parse([':x\n: y\nData: a\nDATA: b\n\uFEFFdata: c\nfoo: d\n\n']);
    expect(items).toEqual([{ kind: 'dispatch', lastEventId: '', message: null }]);
  });

  it('B-35: U+0000 を含む id は無視し、含まなければ空文字列も含めて置き換える', () => {
    expect(lastId(parse(['id: 1\n\nid: a\u0000b\n\n']))).toBe('1');
    expect(lastId(parse(['id: 1\n\nid\n\n']))).toBe('');
    expect(lastId(parse(['id: 1\n\nid: 2\n\n']))).toBe('2');
  });

  it('B-36: ASCII 数字だけの retry だけを採用し、それ以外は無視する', () => {
    // ' 1' は ':' のあとの空白 1 つが取り除かれて有効になる(SPEC-44)ので、空白入りの例は '  1'。
    const invalid = ['', '+1', '-1', '1.5', '  1', '1 ', '1 2', '１', 'x', '1e3'];
    for (const v of invalid) {
      expect(parse([`retry:${v}\n`])).toEqual([]);
    }
    expect(parse(['retry: 0\nretry: 0012\n'])).toEqual([
      { kind: 'retry', ms: 0 },
      { kind: 'retry', ms: 12 },
    ]);
  });

  it('B-37: 2147483647 を超える retry は 2147483647 に切り詰める(QQ なし、回答 Q-06)', () => {
    expect(parse(['retry: 2147483647\n'])).toEqual([{ kind: 'retry', ms: MAX_RETRY_MS }]);
    expect(parse(['retry: 2147483648\n'])).toEqual([{ kind: 'retry', ms: MAX_RETRY_MS }]);
    expect(parse([`retry: ${'9'.repeat(400)}\n`])).toEqual([{ kind: 'retry', ms: MAX_RETRY_MS }]);
  });
});

describe('解析器: 配信(ledger §1.5)', () => {
  it('B-40: data のないブロックは message を作らないが、ID は更新する', () => {
    expect(parse(['id: 5\nevent: x\n\n'])).toEqual([{ kind: 'dispatch', lastEventId: '5', message: null }]);
    // イベント型バッファも空になる(次のブロックに持ち越さない)。
    expect(messages(parse(['event: x\n\ndata: a\n\n']))).toEqual([{ event: 'message', data: 'a' }]);
  });

  it('B-41: data の末尾の LF を 1 つだけ取り除く(複数行、空の data)', () => {
    expect(messages(parse(['data: a\ndata: b\n\n']))).toEqual([{ event: 'message', data: 'a\nb' }]);
    expect(messages(parse(['data\ndata\n\n']))).toEqual([{ event: 'message', data: '\n' }]);
  });

  it('B-42: イベント型が空なら message、空でなければその値', () => {
    expect(messages(parse(['data: a\n\nevent: custom\ndata: b\n\nevent\ndata: c\n\n']))).toEqual([
      { event: 'message', data: 'a' },
      { event: 'custom', data: 'b' },
      { event: 'message', data: 'c' },
    ]);
  });

  it('B-45: ID バッファは初期値(前の接続の「最後のイベント ID」)を引き継いで始まる', () => {
    expect(parse(['data: a\n\n'], 'prev')).toEqual([
      { kind: 'dispatch', lastEventId: 'prev', message: { event: 'message', data: 'a' } },
    ]);
    expect(parse(['data: a\n\n'], '')).toEqual([{ kind: 'dispatch', lastEventId: '', message: { event: 'message', data: 'a' } }]);
  });
});
