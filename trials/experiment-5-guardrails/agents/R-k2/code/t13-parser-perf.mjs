// 解析器: 1 バイトずつのチャンクで長い行・多数の data 行を流したときの時間(二乗にならないか)
import { EventStreamParser } from '../target/dist/parser.js';

function time(label, n, makeBytes) {
  let got = 0;
  const p = new EventStreamParser({ isActive: () => true, retry() {}, dispatch: (id, ev) => { if (ev) got += ev.data.length; } }, null);
  const bytes = makeBytes(n);
  const t0 = performance.now();
  for (let i = 0; i < bytes.length; i++) p.push(bytes.subarray(i, i + 1));
  console.log(label, 'n', n, 'ms', (performance.now() - t0).toFixed(0), 'data length', got);
}
const enc = new TextEncoder();
for (const n of [100000, 400000]) {
  time('1-byte chunks, one long line', n, (k) => enc.encode('data: ' + 'x'.repeat(k) + '\n\n'));
  time('1-byte chunks, many data lines', n, (k) => enc.encode('data: x\n'.repeat(k / 8) + '\n'));
}
