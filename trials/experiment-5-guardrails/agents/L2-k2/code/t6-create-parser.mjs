// 生成時の引数の検査と、解析器(dist/parser.js)を直接動かす確かめ
import vm from 'node:vm';
import { out, createEventStream } from './h.mjs';
import { EventStreamParser } from '../target/dist/parser.js';
globalThis.fetch = () => new Promise(() => {}); // 接続しない

function tryCreate(id, url, opts) {
  try { const s = createEventStream(url, opts); s.close(); return 'accepted'; } catch (e) { return `${e.name}`; }
}
const H = 'http://127.0.0.1:1/';
const cases = [
  ['S-01 relative', '/events'], ['S-02 empty', ''], ['S-03 ws', 'ws://a/'], ['S-03 file', 'file:///x'], ['S-03 data', 'data:,x'], ['S-03 ftp', 'ftp://a/'],
  ['S-04 HTTP upper', 'HTTP://a/'], ['S-05 cred', 'http://u:p@a/'], ['S-06 frag', 'http://a/#f'], ['S-07 spaces/tab', ' http://a/\tx '], ['S-09 port', 'http://a:99999/'],
  ['S-08 String obj', new String(H)], ['S-08 href obj', { href: H }], ['S-08 URL subclass', new (class extends URL {})(H)],
];
for (const [id, u] of cases) out(id.split(' ')[0], id, '→', tryCreate(id, u));
const ocases = [
  ['S-10 array', []], ['S-10 function', () => {}], ['S-10 Date', new Date()], ['S-10 null', null], ['S-11 unknown keys', { withCredentials: true, method: 'POST', body: 'x' }],
  ['S-13 headers null', { headers: null }], ['S-18 -0', { retryMs: -0 }], ['S-19 "1000"', { retryMs: '1000' }], ['S-19 1000n', { retryMs: 1000n }], ['S-19 Number obj', { retryMs: new Number(1000) }],
  ['S-20 2147483648', { retryMs: 2147483648 }], ['S-20 -1', { retryMs: -1 }], ['S-20 1.5', { retryMs: 1.5 }], ['S-20 NaN', { retryMs: NaN }], ['S-20 Inf', { retryMs: Infinity }],
  ['S-21 null', { signal: null }], ['S-22 duck', { signal: { aborted: false, addEventListener() {}, removeEventListener() {} } }],
];
for (const [id, o] of ocases) out(id.split(' ')[0], id, '→', tryCreate(id, H, o));
// S-12: 検査の順序
out('S-12', 'bad url + bad retry →', tryCreate('', 'nope', { retryMs: -1 }), '; aborted signal + bad url →', tryCreate('', 'nope', { signal: AbortSignal.abort() }), '; bad headers + bad retry →', tryCreate('', H, { headers: 5, retryMs: 'x' }));
// C-15: headers の反復子が TypeError 以外を投げる
{
  const h = { [Symbol.iterator]() { throw new RangeError('iter boom'); } };
  out('C-15', 'iterator throws RangeError →', tryCreate('', H, { headers: h }));
}
// C-16/V-14: getter の回数、後から違う値
{
  const count = { headers: 0, retryMs: 0, signal: 0 };
  const o = {};
  for (const k of Object.keys(count)) Object.defineProperty(o, k, { get() { count[k]++; if (k === 'headers') return count[k] === 1 ? { 'x-a': '1' } : undefined; return undefined; } });
  out('C-16/V-14', tryCreate('', H, o), 'getter calls', JSON.stringify(count));
  const o2 = { get retryMs() { throw new SyntaxError('getter boom'); } };
  out('C-16', 'getter throws SyntaxError →', tryCreate('', H, o2));
}
// S-23/S-24: on() の名前と listener
{
  const s = createEventStream(H);
  const r = [];
  for (const n of ['Message', '', Symbol('message'), 1]) { try { s.on(n, () => {}); r.push('ok'); } catch (e) { r.push(e.name); } }
  try { s.on('message', { handleEvent() {} }); r.push('handleEvent ok'); } catch (e) { r.push('handleEvent ' + e.name); }
  s.close();
  out('S-23/S-24', r.join(','));
}
// F-01/F-25: 公開する名前
{
  const m = await import('../target/dist/index.js');
  out('F-25', 'exports', Object.keys(m).join(','), 'default' in m ? 'has default' : 'no default');
}

// 解析器
function parse(chunks, initialId = null, closeAfter = Infinity) {
  const msgs = []; const retries = []; let active = true;
  const p = new EventStreamParser({
    dispatch: (id, ev) => { if (ev) { msgs.push({ ...ev, id }); if (msgs.length >= closeAfter) active = false; } else msgs.push({ nodispatch: true, id }); },
    retry: (ms) => retries.push(ms),
    isActive: () => active,
  }, initialId);
  const enc = new TextEncoder();
  for (const c of chunks) p.push(typeof c === 'string' ? enc.encode(c) : Uint8Array.from(c));
  return JSON.stringify({ msgs, retries });
}
out('S-25', parse(['retry: 1e3\nretry: -1\nretry: +5\nretry: ５\nretry:  10\nretry: 10 \n']));
out('S-26', parse(['retry: 99999999999999999999\n']));
out('S-27', parse(['retry: 0001000\n']));
out('S-43', parse(['retry: 0\nretry: 2147483647\n']));
out('S-28', parse(['Data: x\ndata : y\nID: 3\ndata: z\n\n']));
out('S-29', parse(['id: 1\n\nid: a\u0000b\ndata: x\n\n']));
out('S-35', parse([[0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf], 'data: x\n\n']).replace(/\ufeff/g, '<BOM>'));
out('S-36', parse([[0xef, 0xbb], [0xbf], 'data: x\n\n']).replace(/\ufeff/g, '<BOM>'));
out('S-38', parse(['data: a\r', '\ndata: b\r\n\r\n', 'data: c\r\rdata: d\n\n']));
out('S-39', parse(['data\ndata\n\n']));
out('S-40', parse(['data:\n\n']));
out('S-41/F-41', parse(['event: foo\n\nevent:\ndata: x\n\n']));
out('S-45/F-52', parse([':\n: c\ndata: a\n: mid\ndata: b\n\n']));
out('S-46', parse(['event:  \ndata: x\n\n']));
out('F-30', parse(['data:\tx\n\n']));
out('F-31', parse(['id: 1\nid: 2\ndata: x\n\n']));
out('F-51', parse(['data: a\ndata:\n\n']));
out('F-55', parse(['data: a\u0000b\ufffd\n\n']).replace(/\u0000/g, '<NUL>'));
out('F-32', parse(['event: error\ndata: x\n\n']));
out('N-25/F-33', parse(['id: 5\n\ndata: x\n\nid\ndata: y\n\n']));
out('R-01/N-16', 'close after 1st msg; rest has retry:', parse(['data: a\n\nretry: 5\nid: 9\ndata: b\n\n'], null, 1));
out('S-34/P-10', parse([[0x64, 0x61, 0x74, 0x61, 0x3a, 0x20, 0xe3, 0x81], [0x82, 0x0a, 0x0a, 0xff, 0x0a]]));
