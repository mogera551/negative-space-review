// p18 の初期値あり版: 最後のイベント ID の初期値(引数 4 番目)を参照実装と実装の両方に与える
// パーサーの差分ファジング: WHATWG の手順をそのまま書いた参照実装と、ランダムなバイト分割で比べる
const INIT = process.argv[4] ?? 'resume-1';
import { EventStreamParser } from './lib.mjs';
const enc = new TextEncoder();

// 参照実装: 全文を一度にデコードし、行に分けて WHATWG の手順で処理する
function reference(bytes) {
  let text = new TextDecoder('utf-8').decode(bytes); // 既定で先頭 BOM を 1 つ取り除く
  const lines = [];
  let cur = '';
  let terminated = []; // 改行で終わった行だけを処理する(最後の未完の行は捨てる)
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\r') { terminated.push(cur); cur = ''; if (text[i + 1] === '\n') i++; }
    else if (c === '\n') { terminated.push(cur); cur = ''; }
    else cur += c;
  }
  const out = { events: [], retries: [], lastId: INIT };
  let data = '', type = '', idBuf = INIT, lastId = INIT;
  for (const line of terminated) {
    if (line === '') {
      lastId = idBuf;
      if (data === '') { type = ''; continue; }
      if (data.endsWith('\n')) data = data.slice(0, -1);
      const ev = { event: type === '' ? 'message' : type, data };
      if (lastId !== '') ev.id = lastId;
      out.events.push(ev);
      data = ''; type = '';
      continue;
    }
    if (line[0] === ':') continue;
    const k = line.indexOf(':');
    let f, v;
    if (k === -1) { f = line; v = ''; } else { f = line.slice(0, k); v = line.slice(k + 1); if (v[0] === ' ') v = v.slice(1); }
    if (f === 'event') type = v;
    else if (f === 'data') data += v + '\n';
    else if (f === 'id') { if (!v.includes('\0')) idBuf = v; }
    else if (f === 'retry') { if (/^[0-9]+$/.test(v)) out.retries.push(Number(v)); }
  }
  out.lastId = lastId;
  return out;
}

function impl(bytes, cuts) {
  const out = { events: [], retries: [], lastId: '' };
  const p = new EventStreamParser({ onEvent: (e) => out.events.push(e), onRetry: (ms) => out.retries.push(ms) }, INIT);
  let prev = 0;
  for (const c of [...cuts, bytes.length]) { p.push(bytes.subarray(prev, c)); prev = c; }
  p.end();
  out.lastId = p.lastEventId;
  return out;
}

// 乱数(再現できるように固定シード)
let seed = Number(process.argv[2] ?? 12345);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const tokens = ['data', 'data:', 'data: ', 'id:', 'id: ', 'id', 'event:', 'event: ', 'retry:', 'retry: ', ':', ' ', 'x', '1', '42',
  'é', '日', '😀', '\u0000', '\r', '\n', '\r\n', '\n\n', '\r\r', 'Data:', 'foo:', '\uFEFF'];
let fails = 0;
const N = Number(process.argv[3] ?? 20000);
for (let n = 0; n < N; n++) {
  let s = rnd() < 0.2 ? '\uFEFF' : '';
  const len = 1 + Math.floor(rnd() * 30);
  for (let i = 0; i < len; i++) s += pick(tokens);
  let bytes = enc.encode(s);
  if (rnd() < 0.1) { // 不正なバイトを混ぜる
    const b = Array.from(bytes); b.splice(Math.floor(rnd() * b.length), 0, pick([0xff, 0xc3, 0xe3, 0x80])); bytes = Uint8Array.from(b);
  }
  const cuts = [];
  for (let i = 1; i < bytes.length; i++) if (rnd() < 0.3) cuts.push(i);
  const a = JSON.stringify(reference(bytes));
  const b = JSON.stringify(impl(bytes, cuts));
  if (a !== b) {
    fails++;
    if (fails <= 5) console.log('MISMATCH input=', JSON.stringify(s), 'cuts=', JSON.stringify(cuts), '\n ref =', a, '\n impl=', b);
  }
}
console.log(`cases=${N} mismatches=${fails}`);
