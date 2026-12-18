// 大きな行・細かいチャンクでの処理時間(二乗時間になっていないか)
import { EventStreamParser } from './lib.mjs';
const enc = new TextEncoder();

function time(label, size, chunk) {
  const body = enc.encode('data: ' + 'x'.repeat(size) + '\n\n');
  let got = 0;
  const p = new EventStreamParser({ onEvent: (e) => { got = e.data.length; } });
  const t0 = performance.now();
  for (let i = 0; i < body.length; i += chunk) p.push(body.subarray(i, i + chunk));
  p.end();
  console.log(label, `size=${size} chunk=${chunk} -> ${Math.round(performance.now() - t0)}ms, got=${got}`);
}
time('one long line', 1_000_000, 64);
time('one long line', 4_000_000, 64);
time('one long line', 16_000_000, 1024);

// 多数の data 行
const many = enc.encode('data: abc\n'.repeat(200_000) + '\n');
let n = 0;
const p = new EventStreamParser({ onEvent: (e) => { n = e.data.length; } });
const t0 = performance.now();
for (let i = 0; i < many.length; i += 100) p.push(many.subarray(i, i + 100));
console.log('200k data lines ->', Math.round(performance.now() - t0), 'ms, data length', n);
