// 解析器の差分テスト: SPEC-50〜SPEC-57 から書いた参照の実装と、乱数の入力・乱数のチャンク分割で突き合わせる
import { EventStreamParser } from '../target/dist/parser.js';

let seed = Number(process.argv[2] ?? 12345);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

/** 参照: 全体を一度に復号し、行に分け、手順どおりに処理する(本文の終わりで未完のものは捨てる) */
function reference(bytes, initialId) {
  let text = new TextDecoder('utf-8').decode(bytes); // fatal: false、先頭の BOM を 1 つ取る
  const out = [];
  // 行の切り出し。最後の行末より後ろは捨てる(SPEC-56)
  const lines = [];
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\r') { lines.push(cur); cur = ''; if (text[i + 1] === '\n') i++; }
    else if (c === '\n') { lines.push(cur); cur = ''; }
    else cur += c;
  }
  let data = '', type = '', idBuf = initialId;
  for (const line of lines) {
    if (line === '') {
      const lastId = idBuf;
      if (data === '') { type = ''; out.push(['d', lastId, null]); continue; }
      out.push(['d', lastId, { type: type === '' ? 'message' : type, data: data.slice(0, -1) }]);
      data = ''; type = '';
      continue;
    }
    if (line[0] === ':') continue;
    const k = line.indexOf(':');
    let name, value;
    if (k === -1) { name = line; value = ''; } else { name = line.slice(0, k); value = line.slice(k + 1); if (value[0] === ' ') value = value.slice(1); }
    if (name === 'event') type = value;
    else if (name === 'data') data += value + '\n';
    else if (name === 'id') { if (!value.includes('\0')) idBuf = value; }
    else if (name === 'retry') { if (/^[0-9]+$/.test(value)) out.push(['r', Math.min(Number(value), 2147483647)]); }
  }
  return out;
}

function actual(bytes, splits, initialId) {
  const out = [];
  const p = new EventStreamParser({
    isActive: () => true,
    retry: (ms) => out.push(['r', ms]),
    dispatch: (id, ev) => out.push(['d', id, ev === null ? null : { type: ev.type, data: ev.data }]),
  }, initialId);
  let prev = 0;
  for (const s of [...splits, bytes.length]) { p.push(bytes.subarray(prev, s)); prev = s; }
  p.end();
  return out;
}

const pieces = ['data', 'data:', 'data: ', 'event: ', 'id: ', 'id', 'retry: ', 'retry:', ':', ' ', '\t', 'x', 'é', 'あ', '🎉', '\u0000', '\r', '\n', '\r\n', '\n\n', '\r\r', '12', '007', 'Data', '\uFEFF', 'message', '\u2028'];
const rawBytes = [[0xef, 0xbb, 0xbf], [0xff], [0xe3, 0x81], [0x80], [0xc3], [0xed, 0xa0, 0x80], [0xf0, 0x9f]];
const enc = new TextEncoder();
let fails = 0;
const N = Number(process.argv[3] ?? 20000);
for (let iter = 0; iter < N; iter++) {
  const parts = [];
  if (rnd() < 0.3) parts.push(Uint8Array.from([0xef, 0xbb, 0xbf]));
  const len = 1 + Math.floor(rnd() * 25);
  for (let j = 0; j < len; j++) parts.push(rnd() < 0.1 ? Uint8Array.from(pick(rawBytes)) : enc.encode(pick(pieces)));
  const total = parts.reduce((a, b) => a + b.length, 0);
  const bytes = new Uint8Array(total);
  let o = 0; for (const p of parts) { bytes.set(p, o); o += p.length; }
  const nSplit = Math.floor(rnd() * 6);
  const splits = [...new Set(Array.from({ length: nSplit }, () => Math.floor(rnd() * (bytes.length + 1))))].sort((a, b) => a - b);
  const initialId = pick([null, '', 'prev']);
  const a = JSON.stringify(actual(bytes, splits, initialId));
  const r = JSON.stringify(reference(bytes, initialId));
  if (a !== r) {
    fails++;
    if (fails <= 5) console.log('MISMATCH', JSON.stringify([...bytes]), 'splits', splits, 'init', initialId, '\n  actual', a, '\n  ref   ', r);
  }
}
console.log('iterations', N, 'mismatches', fails);
