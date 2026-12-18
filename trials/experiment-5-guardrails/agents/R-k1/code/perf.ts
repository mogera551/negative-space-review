// 同じ name の項目を大量に add したときの時間(#takeStartable が毎回待ちを全部なめる)と、
// 異なる name を大量に add したときの時間を比べる。送り手は応答しない偽物。
import { createQueueWith } from '../target/src/queue.ts';

function makeQueue() {
  let started = 0;
  const q = createQueueWith(
    { endpoint: 'http://h.test/up', concurrency: 2 },
    {
      transport: () => {
        started++;
        return new Promise(() => {});
      },
      timers: { setTimeout: () => 0, clearTimeout: () => {} },
      retryDelayMs: () => 1,
      newId: (() => {
        let i = 0;
        return () => `id${++i}`;
      })(),
      reportListenerError: () => {},
    },
  );
  return { q, started: () => started };
}

for (const n of [5_000, 10_000, 20_000, 40_000]) {
  const a = makeQueue();
  let t = performance.now();
  for (let i = 0; i < n; i++) a.q.add({ name: 'same', data: new Uint8Array(0) });
  const same = performance.now() - t;
  const b = makeQueue();
  t = performance.now();
  for (let i = 0; i < n; i++) b.q.add({ name: `f${i}`, data: new Uint8Array(0) });
  const diff = performance.now() - t;
  console.log(`n=${n}: 同名 ${same.toFixed(0)} ms(started=${a.started()}), 別名 ${diff.toFixed(0)} ms(started=${b.started()})`);
}

// subarray を渡したときの複製
{
  const seen: number[][] = [];
  const q = createQueueWith(
    { endpoint: 'http://h.test/up' },
    {
      transport: (req) => {
        seen.push([...req.body]);
        return new Promise(() => {});
      },
      timers: { setTimeout: () => 0, clearTimeout: () => {} },
      retryDelayMs: () => 1,
      newId: () => crypto.randomUUID(),
      reportListenerError: () => {},
    },
  );
  const big = Uint8Array.from({ length: 30 }, (_, i) => i);
  q.add({ name: 'sub', data: big.subarray(10, 15) });
  big.fill(0);
  console.log('subarray(10,15) を渡して元を 0 で埋めた後の本文:', JSON.stringify(seen[0]));
}
