// 差分ファズ: SPEC §6 の文章から独立に書いた参照解析器と、dist/parser.js の EventStreamParser を比べる。
// ランダムなバイト列を、ランダムな位置で分割して与える。比較するのは、項目の列(retry と dispatch)。
import { EventStreamParser } from '../target/dist/parser.js';

const MAX = 2147483647;
function reference(bytes, initialId) {
  // SPEC-40: 全体を UTF-8 として復号(不正は U+FFFD)、先頭の BOM を 1 つ取り除く
  let text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // SPEC-41: 行の終わりは CRLF/LF/CR。最後の終わっていない行は捨てる(SPEC-52)
  const lines = [];
  let i = 0, start = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '\r' || c === '\n') {
      lines.push(text.slice(start, i));
      if (c === '\r' && text[i + 1] === '\n') i++;
      start = i + 1;
    }
    i++;
  }
  const items = [];
  let data = '', type = '', id = initialId;
  for (const line of lines) {
    if (line === '') {
      if (data === '') { items.push({ kind: 'dispatch', lastEventId: id, message: null }); type = ''; continue; }
      items.push({ kind: 'dispatch', lastEventId: id, message: { event: type === '' ? 'message' : type, data: data.slice(0, -1) } });
      data = ''; type = '';
      continue;
    }
    if (line[0] === ':') continue;
    const k = line.indexOf(':');
    const name = k === -1 ? line : line.slice(0, k);
    let value = k === -1 ? '' : line.slice(k + 1);
    if (value[0] === ' ') value = value.slice(1);
    if (name === 'event') type = value;
    else if (name === 'data') data += value + '\n';
    else if (name === 'id') { if (!value.includes('\0')) id = value; }
    else if (name === 'retry') { if (/^[0-9]+$/.test(value)) items.push({ kind: 'retry', ms: Math.min(Number(value), MAX) }); }
  }
  return items;
}

const enc = new TextEncoder();
const pieces = ['data', 'event', 'id', 'retry', ':', ' ', '  ', '\r', '\n', '\r\n', 'x', '1', '42', '\0', '\ufeff', 'é', '日', '😀', 'Data', 'eve', 'nt', '\t', '9999999999999'];
const rawPieces = [[0xff], [0xe6], [0xe6, 0x97], [0xef, 0xbb, 0xbf], [0xf0, 0x9f]];
let seed = 12345;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };

let failures = 0;
const RUNS = 30000;
for (let run = 0; run < RUNS; run++) {
  const parts = [];
  const len = rnd(25);
  for (let j = 0; j < len; j++) {
    if (rnd(8) === 0) parts.push(...rawPieces[rnd(rawPieces.length)]);
    else parts.push(...enc.encode(pieces[rnd(pieces.length)]));
  }
  const bytes = Uint8Array.from(parts);
  const initial = rnd(3) === 0 ? 'init' : '';
  const expected = reference(bytes, initial);
  // ランダムな分割
  const p = new EventStreamParser(initial);
  const got = [];
  let pos = 0;
  while (pos < bytes.length) {
    const n = 1 + rnd(Math.max(1, bytes.length - pos));
    got.push(...p.feed(bytes.subarray(pos, pos + n)));
    pos += n;
  }
  p.end();
  if (JSON.stringify(got) !== JSON.stringify(expected)) {
    failures++;
    if (failures <= 3) console.log('MISMATCH', JSON.stringify(Buffer.from(bytes).toString('latin1')), '\n got', JSON.stringify(got), '\n exp', JSON.stringify(expected));
  }
}
console.log(`runs ${RUNS}, mismatches ${failures}`);
