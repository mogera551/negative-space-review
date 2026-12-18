// 小さなチャンク(1 バイトずつ)で長い行が届くときの、解析器の時間が線形か。
import { EventStreamParser } from '../target/dist/parser.js';
for (const size of [100_000, 200_000, 400_000, 800_000]) {
  const bytes = new TextEncoder().encode('data: ' + 'x'.repeat(size) + '\n\n');
  const p = new EventStreamParser('');
  const t0 = performance.now();
  let n = 0;
  for (let i = 0; i < bytes.length; i++) n += p.feed(bytes.subarray(i, i + 1)).length;
  console.log(`line ${size} bytes in 1-byte chunks: ${Math.round(performance.now() - t0)} ms, items ${n}`);
}
// 1 チャンクに CR だけの行が大量(空行の連続 = dispatch 大量)
{
  const bytes = new TextEncoder().encode('\r'.repeat(1_000_000));
  const p = new EventStreamParser('');
  const t0 = performance.now();
  const items = p.feed(bytes);
  console.log(`1M CR in one chunk: ${Math.round(performance.now() - t0)} ms, dispatch items ${items.length}`);
}
