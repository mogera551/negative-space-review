// パーサーを直接動かす(公開 API の EventStreamParser)。同じ入力をクライアント経由でも t3 で流す。
import { EventStreamParser, show } from './lib.mjs';

const enc = (s) => new TextEncoder().encode(s);
function run(chunks, init = '') {
  const out = [];
  const p = new EventStreamParser({
    onEvent: (e) => out.push(e),
    onRetry: (ms) => out.push('retry=' + ms),
    onLastEventId: (id) => out.push('lastId=' + JSON.stringify(id)),
  }, init);
  for (const c of chunks) p.push(typeof c === 'string' ? enc(c) : c);
  p.end();
  out.push('final=' + JSON.stringify(p.lastEventId));
  return out;
}
const cases = {
  'F-15 data only': ['data\n\n'],
  'F-15 data: only': ['data:\n\n'],
  'F-16 two ids': ['id: a\nid: b\ndata: x\n\n'],
  'F-17 two events': ['event: a\nevent: b\ndata: x\n\n'],
  'V-17 event carry': ['event: a\n\ndata: x\n\n'],
  'V-18 trailing LF': ['data: a\ndata: b\n\n'],
  'N-18 comments only': [': ping\n\n: ping\n\n'],
  'N-19 id 0': ['id: 0\ndata: x\n\n'],
  'S-48 event open': ['event: open\ndata: x\n\nevent: close\ndata: y\n\n'],
  'S-49 event trailing sp': ['event: foo \ndata: x\n\n'],
  'S-51 event empty': ['event:\ndata: x\n\n'],
  'S-14 retry big': ['retry: 3000000000\n', 'retry: 99999999999999999999\n\n'],
  'S-15 retry 0': ['retry: 0\n\n'],
  'S-16 retry 007': ['retry: 007\n\n'],
  'S-17 retry bad': ['retry:\nretry: -1\nretry: 1e3\nretry: 100ms\nretry: 100 \nretry:  100\n\n'],
  'S-18 fullwidth': ['retry: １００\n\n'],
  'S-58 retry only name': ['retry\n\n'],
  'S-19 case': ['Data: x\nEVENT: y\n\ndata: z\n\n'],
  'S-20 data name only': ['data\ndata\n\n'],
  'S-21 colon': ['data:a:b\n\n'],
  'S-22 tab': ['data:\tx\n\n'],
  'S-23 two spaces': ['data:  x\n\n'],
  'S-24 leading space': [' data: x\n\ndata: y\n\n'],
  'S-25 two BOM': [new Uint8Array([0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf]), 'data: x\n\ndata: y\n\n'],
  'S-26 BOM split': [new Uint8Array([0xef]), new Uint8Array([0xbb]), new Uint8Array([0xbf]), 'data: x\n\n'],
  'S-27 mid FEFF': ['data: a\uFEFFb\n\n'],
  'S-28 invalid utf8': [new Uint8Array([0x64, 0x61, 0x74, 0x61, 0x3a, 0x20, 0xff, 0xfe, 0x0a, 0x0a])],
  'S-29 CRCR / LFCR': ['data: a\r\rdata: b\n\rdata: c\n\n'],
  'S-30 CR|LF split': ['data: a\r', '\ndata: b\r\n\r\n'],
  'S-31 NUL data': ['event: a\u0000b\ndata: c\u0000d\n\n'],
  'S-59 id name only': ['id: x\n\nid\n\ndata: y\n\n'],
  'V-08 NUL id': ['id: a\ndata: 1\n\nid: b\u0000\ndata: 2\n\n'],
  'V-09 id-only block': ['id: 7\n\ndata: x\n\n'],
  'V-11 retry in unterminated': ['data: x\n\nretry: 1234\ndata: y'],
  'P-04 last blank lost': ['id: 1\ndata: a\n\nid: 2\ndata: b\n'],
  'F-33 trailing partial utf8': ['data: x\n\n', new Uint8Array([0x64, 0x61, 0x74, 0x61, 0x3a, 0xe3, 0x81])],
  'F-34 ends with CR': ['data: x\n\r'],
  'F-35 zero chunk': [new Uint8Array(0), 'data: x\n\n', new Uint8Array(0)],
  'W-05 partial line kept': ['data: abc', 'def\n\n'],
  'V-01 initial abc, no id': ['data: x\n\n'],
  'V-07 id reset': ['id: 1\ndata: a\n\nid:\ndata: b\n\n'],
  'P-15 same id twice': ['id: 1\ndata: a\n\nid: 1\ndata: a\n\n'],
};
for (const [k, chunks] of Object.entries(cases)) show(k, run(chunks, k.startsWith('V-01') ? 'abc' : ''));

// F-23 shift_jis bytes are decoded as UTF-8 (parser has no charset input)
show('F-23 sjis bytes', run([new Uint8Array([0x64, 0x61, 0x74, 0x61, 0x3a, 0x20, 0x82, 0xa0, 0x0a, 0x0a])]));
