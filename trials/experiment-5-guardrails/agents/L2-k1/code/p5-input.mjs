// 入力の検査と、V-06 の組み直し。偽の送り手(何も送らない)を使う。
import { createQueueWith, defaultInternals } from './h.mjs';

const sent = [];
function mk(options, transport) {
  return createQueueWith(options, {
    ...defaultInternals(),
    transport: transport ?? ((req) => { sent.push({ url: req.url.href, body: Array.from(req.body.slice(0, 8)), len: req.body.byteLength, headers: req.headers }); return new Promise(() => {}); }),
  });
}
const R = {};
const t = (name, fn) => { try { const v = fn(); R[name] = v === undefined ? 'ok(undefined)' : v; } catch (e) { R[name] = `${e?.name}: ${e?.message}`; } };
const E = 'http://h';

t('F-01 知らないキー', () => { const q = mk({ endpoint: E, timeout: 5, headers: { a: 1 }, concurency: 0 }); q.add({ name: 'f01', data: new Uint8Array(1) }); return `accepted; headers sent=${JSON.stringify(sent.at(-1).headers)}`; });
t('F-30 メソッドを取り出して呼ぶ', () => { const { add } = mk({ endpoint: E }); return add({ name: 'a', data: new Uint8Array(1) }); });
t('S-01 options 省略', () => mk(undefined));
t('S-02 options null', () => mk(null));
t('S-03 配列', () => { const a = []; a.endpoint = E; mk(a); return 'accepted'; });
t('S-03 関数', () => { const f = () => {}; f.endpoint = E; mk(f); return 'accepted'; });
t('S-04 空文字', () => mk({ endpoint: '' }));
t('S-05 相対', () => mk({ endpoint: '/upload' }));
t('S-06 ftp', () => mk({ endpoint: 'ftp://h/' }));
t('S-07 クエリ', () => mk({ endpoint: 'http://h/?a=1' }));
t('S-08 末尾 ?', () => mk({ endpoint: 'http://h/x?' }));
t('S-09 前後の空白', () => { const q = mk({ endpoint: '  http://h/up \n' }); q.add({ name: 's09', data: new Uint8Array(1) }); return sent.at(-1).url; });
t('S-09b 中の改行・タブ', () => { const q = mk({ endpoint: 'http://h/u\tp\n/' }); q.add({ name: 's09b', data: new Uint8Array(1) }); return sent.at(-1).url; });
t('S-10 大文字スキーム', () => { const q = mk({ endpoint: 'HTTP://H/Up' }); q.add({ name: 's10', data: new Uint8Array(1) }); return sent.at(-1).url; });
t('S-13 ポート 0', () => { mk({ endpoint: 'http://h:0/' }); return 'accepted'; });
t('S-14 URL オブジェクト', () => mk({ endpoint: new URL(E) }));
t('S-15 concurrency 0', () => mk({ endpoint: E, concurrency: 0 }));
t('S-16 concurrency -1', () => mk({ endpoint: E, concurrency: -1 }));
t('S-17 1.5', () => mk({ endpoint: E, concurrency: 1.5 }));
t('S-18 NaN', () => mk({ endpoint: E, concurrency: NaN }));
t('S-19 Infinity', () => mk({ endpoint: E, concurrency: Infinity }));
t('S-20 "2"', () => mk({ endpoint: E, concurrency: '2' }));
t('S-20 2n', () => mk({ endpoint: E, concurrency: 2n }));
t('S-21 undefined', () => { mk({ endpoint: E, concurrency: undefined }); return 'accepted'; });
t('S-22 null', () => mk({ endpoint: E, concurrency: null }));
t('S-23/S-24 2**60', () => { mk({ endpoint: E, concurrency: 2 ** 60, retries: 2 ** 60 }); return 'accepted'; });
t('S-27 retries 1e9', () => { mk({ endpoint: E, retries: 1e9 }); return 'accepted'; });
t('S-26 retries -1', () => mk({ endpoint: E, retries: -1 }));
t('S-28 retries -0', () => { mk({ endpoint: E, retries: -0 }); return 'accepted'; });
const q = mk({ endpoint: 'http://h/up/', concurrency: 1000 });
t('S-30 add()', () => q.add());
t('S-31 add(null)', () => q.add(null));
t('S-32 name 空', () => q.add({ name: '', data: new Uint8Array(1) }));
t('S-33 /a', () => q.add({ name: '/a', data: new Uint8Array(1) }));
t('S-33 a//b', () => q.add({ name: 'a//b', data: new Uint8Array(1) }));
t('S-34 a/../b', () => q.add({ name: 'a/../b', data: new Uint8Array(1) }));
t('S-35 ... と .a', () => { q.add({ name: '...', data: new Uint8Array(1) }); q.add({ name: '.a', data: new Uint8Array(1) }); return sent.slice(-2).map((s) => s.url).join(' '); });
t('S-36 \\ %2e%2e ? #', () => { q.add({ name: '\\/%2e%2e/?#', data: new Uint8Array(1) }); return sent.at(-1).url; });
t('S-37 制御文字', () => { q.add({ name: 'a\u0000\n', data: new Uint8Array(1) }); return sent.at(-1).url; });
t('S-38 サロゲート', () => q.add({ name: 'a\uD800', data: new Uint8Array(1) }));
t('S-40 name 数値', () => q.add({ name: 1, data: new Uint8Array(1) }));
t('S-41 String オブジェクト', () => q.add({ name: new String('a'), data: new Uint8Array(1) }));
t('S-42 Buffer', () => { q.add({ name: 'buf', data: Buffer.from('xyz') }); return JSON.stringify(sent.at(-1).body); });
t('S-43 ArrayBuffer', () => q.add({ name: 'x', data: new ArrayBuffer(1) }));
t('S-43 Uint16Array', () => q.add({ name: 'x', data: new Uint16Array(1) }));
t('S-43 DataView', () => q.add({ name: 'x', data: new DataView(new ArrayBuffer(1)) }));
t('S-44 Uint8ClampedArray', () => q.add({ name: 'x', data: new Uint8ClampedArray(1) }));
t('S-45 subarray', () => { const b = new Uint8Array([1, 2, 3, 4, 5]); q.add({ name: 'sub', data: b.subarray(1, 3) }); return `${JSON.stringify(sent.at(-1).body)} len=${sent.at(-1).len}`; });
t('S-46 切り離し済み', () => { const b = new Uint8Array(4); structuredClone(b.buffer, { transfer: [b.buffer] }); return q.add({ name: 'det', data: b }); });
t('S-50 getter が投げる', () => q.add({ get name() { throw new Error('getter'); }, data: new Uint8Array(1) }));
t('S-51 cancel()', () => q.cancel());
t('N-08 cancel(123)', () => q.cancel(123));
t('S-52 cancel("")', () => q.cancel(''));
t('S-53 on("Progress")', () => q.on('Progress', () => {}));
t('S-53 on(Symbol)', () => q.on(Symbol('x'), () => {}));
t('S-54 listener null', () => q.on('done', null));
t('S-58 data 不正なとき id を作らない', () => { let made = 0; const q2 = createQueueWith({ endpoint: E }, { ...defaultInternals(), newId: () => `n${made++}`, transport: () => new Promise(() => {}) }); try { q2.add({ name: 'a', data: 'x' }); } catch {} return `newId calls=${made}`; });
t('X 型を偽った DataView', () => { const dv = new DataView(new ArrayBuffer(4)); Object.defineProperty(dv, Symbol.toStringTag, { value: 'Uint8Array' }); q.add({ name: 'spoof', data: dv }); return `accepted, len sent=${sent.at(-1).len}`; });
t('X 型を偽った Uint16Array', () => { const u = new Uint16Array([0x1234, 0xffff]); Object.defineProperty(u, Symbol.toStringTag, { value: 'Uint8Array' }); q.add({ name: 'spoof16', data: u }); return `accepted, body=${JSON.stringify(sent.at(-1).body)} len=${sent.at(-1).len} (元の byteLength=4)`; });
t('V-08 生成後に options を書き換え', () => { const o = { endpoint: E, concurrency: 1 }; const q3 = mk(o); o.concurrency = 5; o.endpoint = 'http://other'; const before = sent.length; for (let i = 0; i < 3; i++) q3.add({ name: `v08${i}`, data: new Uint8Array(1) }); return `started=${sent.length - before} url=${sent.at(-1).url}`; });
t('V-09 add 後に data を書き換え', () => { const b = new Uint8Array([9, 9]); const q4 = mk({ endpoint: E }); q4.add({ name: 'v09', data: b }); b[0] = 1; return JSON.stringify(sent.at(-1).body); });
t('V-10 SharedArrayBuffer', () => { const b = new Uint8Array(new SharedArrayBuffer(2)); q.add({ name: 'sab', data: b }); return 'accepted'; });

// V-06(組み直し): a と b を同じ契機で成功させる。a の done のリスナーで b を cancel。b の done は積まれているが、まだ配っていない
{
  const ev = [];
  let resolvers = [];
  const q5 = createQueueWith({ endpoint: E }, { ...defaultInternals(), transport: () => new Promise((r) => resolvers.push(r)) });
  const ids = [];
  q5.on('done', (e) => { ev.push(`done:${e.id === ids[0] ? 'a' : 'b'}`); if (e.id === ids[0]) { q5.cancel(ids[1]); ev.push('cancel(b) returned'); } });
  ids.push(q5.add({ name: 'a', data: new Uint8Array(1) }));
  ids.push(q5.add({ name: 'b', data: new Uint8Array(1) }));
  resolvers[0]({ status: 200, statusText: '' });
  resolvers[1]({ status: 200, statusText: '' });
  await new Promise((r) => setImmediate(r));
  R['V-06/C-22 未配信の done を cancel'] = ev.join(' → ');
}
console.log(JSON.stringify(R, null, 1));
