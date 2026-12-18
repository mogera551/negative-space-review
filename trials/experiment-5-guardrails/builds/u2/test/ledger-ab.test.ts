// 分岐台帳 A(生成)・B(add)の行ごとのテスト。テスト名の先頭が台帳の ID。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UnreachableError } from '../src/assert.ts';
import { createUploadQueue } from '../src/index.ts';
import type { UploadQueueOptions } from '../src/types.ts';
import { BASE, bytes, makeHarness, must, sameBytes, settle } from './helpers/fake.ts';

const create = (options: unknown) => createUploadQueue(options as UploadQueueOptions);

test('B-01: options がオブジェクトでなければ TypeError、オブジェクトなら作れる', () => {
  for (const bad of [undefined, null, 1, 'http://x/up', true]) {
    assert.throws(() => create(bad), TypeError);
  }
  assert.doesNotThrow(() => create({ endpoint: 'http://x.test/up' }));
});

test('B-02: endpoint が欠けているか string でなければ TypeError', () => {
  for (const bad of [{}, { endpoint: 1 }, { endpoint: null }, { endpoint: new URL('http://x/') }]) {
    assert.throws(() => create(bad), TypeError);
  }
});

test('B-03: http・https の絶対 URL でなければ TypeError、そうなら作れる', () => {
  for (const bad of ['', '/up', 'up', 'http//x', 'ftp://x.test/up', 'file:///tmp/up', 'ws://x.test']) {
    assert.throws(() => create({ endpoint: bad }), TypeError, bad);
  }
  assert.doesNotThrow(() => create({ endpoint: 'http://x.test/up' }));
  assert.doesNotThrow(() => create({ endpoint: 'https://x.test' }));
});

test('B-04: 末尾の / は 1 つ除いて name をつなぐ', async () => {
  for (const [endpoint, path] of [
    ['http://fake.test/up/', '/up/a.txt'],
    ['http://fake.test/up', '/up/a.txt'],
    ['http://fake.test', '/a.txt'],
  ] as const) {
    const h = makeHarness({ endpoint });
    h.queue.add({ name: 'a.txt', data: bytes(1) });
    assert.equal(must(h.transport.attempts[0]).request.url.pathname, path);
  }
});

test('B-05: endpoint にクエリかフラグメントがあれば TypeError', () => {
  for (const bad of ['http://x.test/up?a=1', 'http://x.test/up?', 'http://x.test/up#f', 'http://x.test/up#']) {
    assert.throws(() => create({ endpoint: bad }), TypeError, bad);
  }
});

test('B-06: concurrency を省くと 2 本まで同時に送る', () => {
  const h = makeHarness();
  for (let i = 0; i < 5; i++) {
    h.queue.add({ name: `f${String(i)}`, data: bytes(1) });
  }
  assert.equal(h.transport.pending().length, 2);
});

test('B-07: concurrency が 1 以上の整数でなければ RangeError、number でなければ TypeError', () => {
  for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => create({ endpoint: BASE, concurrency: bad }), RangeError, String(bad));
  }
  for (const bad of [null, '2', true]) {
    assert.throws(() => create({ endpoint: BASE, concurrency: bad }), TypeError, String(bad));
  }
  assert.doesNotThrow(() => create({ endpoint: BASE, concurrency: 1 }));
});

test('B-08: retries を省くと 3 回まで送り直す(送信は 4 回)', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  for (let i = 0; i < 4; i++) {
    h.transport.pendingFor('a').fail();
    await settle();
    h.timers.fireAll();
  }
  await settle();
  assert.equal(h.transport.countFor('a'), 4);
  assert.equal(h.eventsFor(id).filter((e) => e.type === 'failed').length, 1);
});

test('B-09: retries が 0 以上の整数でなければ RangeError、number でなければ TypeError', () => {
  for (const bad of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => create({ endpoint: BASE, retries: bad }), RangeError, String(bad));
  }
  for (const bad of [null, '3']) {
    assert.throws(() => create({ endpoint: BASE, retries: bad }), TypeError, String(bad));
  }
  assert.doesNotThrow(() => create({ endpoint: BASE, retries: 0 }));
});

test('B-10: retries = 0 なら 1 回だけ送り、失敗しても送り直さない', async () => {
  const h = makeHarness({ retries: 0 });
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  h.transport.pendingFor('a').fail();
  await settle();
  assert.equal(h.timers.entries.length, 0);
  assert.equal(h.transport.attempts.length, 1);
  assert.deepEqual(h.eventsFor(id).map((e) => e.type), ['progress', 'failed']);
});

test('B-11: add の引数がオブジェクトでなければ TypeError', () => {
  const h = makeHarness();
  for (const bad of [undefined, null, 1, 'a']) {
    assert.throws(() => h.queue.add(bad as never), TypeError);
  }
});

test('B-12: name が string でなければ TypeError', () => {
  const h = makeHarness();
  for (const bad of [{ data: bytes(1) }, { name: 1, data: bytes(1) }, { name: null, data: bytes(1) }]) {
    assert.throws(() => h.queue.add(bad as never), TypeError);
  }
});

test('B-13: name が空文字なら TypeError', () => {
  const h = makeHarness();
  assert.throws(() => h.queue.add({ name: '', data: bytes(1) }), TypeError);
  assert.equal(h.transport.attempts.length, 0);
});

test('B-14c: 空の部分・. ・.. を含む name は TypeError', () => {
  const h = makeHarness();
  for (const bad of ['/a', 'a/', 'a//b', '.', '..', 'a/./b', 'a/../b']) {
    assert.throws(() => h.queue.add({ name: bad, data: bytes(1) }), TypeError, bad);
  }
  assert.equal(h.transport.attempts.length, 0);
});

test('B-14: / は階層として残し、それ以外の文字は部分ごとに符号化する', () => {
  const h = makeHarness();
  h.queue.add({ name: 'dir/a b?#%é.txt', data: bytes(1) });
  assert.equal(must(h.transport.attempts[0]).request.url.pathname, '/up/dir/a%20b%3F%23%25%C3%A9.txt');
});

test('B-14b: 対になっていないサロゲートを含む name は TypeError', () => {
  const h = makeHarness();
  assert.throws(() => h.queue.add({ name: 'a\uD800', data: bytes(1) }), TypeError);
  assert.throws(() => h.queue.add({ name: '\uDC00b', data: bytes(1) }), TypeError);
});

test('B-15: data が Uint8Array でなければ TypeError。Buffer は受け付ける', () => {
  const h = makeHarness();
  const bad: unknown[] = [undefined, new ArrayBuffer(1), new DataView(new ArrayBuffer(1)), new Uint16Array(1), new Uint8ClampedArray(1), 'abc', new Blob(['a']), [1, 2]];
  for (const data of bad) {
    assert.throws(() => h.queue.add({ name: 'a', data } as never), TypeError);
  }
  assert.doesNotThrow(() => h.queue.add({ name: 'b', data: Buffer.from('xy') }));
});

test('B-16: 0 バイトの data も本文 0 バイトの PUT で送る', async () => {
  const h = makeHarness();
  const id = h.queue.add({ name: 'empty', data: new Uint8Array(0) });
  const attempt = h.transport.pendingFor('empty');
  assert.equal(attempt.body.byteLength, 0);
  assert.equal(attempt.request.headers['content-length'], '0');
  attempt.respond(200);
  await settle();
  assert.deepEqual(h.eventsFor(id).map((e) => e.type), ['progress', 'done']);
});

test('B-17: 同じ name の項目は前の項目が終わるまで始めない', async () => {
  const h = makeHarness({ concurrency: 3 });
  h.queue.add({ name: 'same', data: bytes(1, 1) });
  h.queue.add({ name: 'same', data: bytes(1, 2) });
  h.queue.add({ name: 'other', data: bytes(1) });
  assert.deepEqual(h.transport.pending().map((a) => a.name).sort(), ['other', 'same']);
  h.transport.pendingFor('same').respond(200);
  await settle();
  const second = h.transport.pendingFor('same');
  assert.ok(sameBytes(second.body, bytes(1, 2)));
});

test('B-18: add の後に data を書き換えても、add の時点の内容を送る', () => {
  const h = makeHarness({ concurrency: 1 });
  const first = bytes(4, 1);
  const second = bytes(4, 2);
  const expected = new Uint8Array(second);
  h.queue.add({ name: 'a', data: first });
  h.queue.add({ name: 'b', data: second });
  second.fill(0);
  h.transport.pendingFor('a').respond(200);
  return settle().then(() => {
    assert.ok(sameBytes(h.transport.pendingFor('b').body, expected));
  });
});

test('B-19: 一時停止中の add は id を返し、送信を始めない', () => {
  const h = makeHarness();
  h.queue.pause();
  const id = h.queue.add({ name: 'a', data: bytes(1) });
  assert.equal(typeof id, 'string');
  assert.equal(h.transport.attempts.length, 0);
});

test('B-20: 枠が埋まっていれば待ちに残す', () => {
  const h = makeHarness({ concurrency: 1 });
  h.queue.add({ name: 'a', data: bytes(1) });
  h.queue.add({ name: 'b', data: bytes(1) });
  assert.deepEqual(h.transport.attempts.map((a) => a.name), ['a']);
});

test('B-20b: 到達不能 — 送信中が concurrency を超えることはない(乱数の操作列)', async () => {
  const { checkNoOverflow } = await import('./helpers/unreachable.ts');
  await checkNoOverflow();
});

test('B-21: 到達不能 — id が重なれば assert が働く', () => {
  const h = makeHarness({}, { newId: () => 'same-id' });
  h.queue.add({ name: 'a', data: bytes(1) });
  assert.throws(() => h.queue.add({ name: 'b', data: bytes(1) }), UnreachableError);
});

test('B-22: add の呼び出しの中ではリスナーを呼ばない', async () => {
  const h = makeHarness();
  h.queue.add({ name: 'a', data: bytes(1) });
  assert.equal(h.events.length, 0);
  await settle();
  assert.equal(h.events.length, 1);
});

test('B-23: 到達不能 — 長さの上限を置かないので 1 万件の add が通る', () => {
  const h = makeHarness();
  h.queue.pause();
  for (let i = 0; i < 10_000; i++) {
    h.queue.add({ name: `f${String(i)}`, data: new Uint8Array(0) });
  }
  assert.equal(h.transport.attempts.length, 0);
});
