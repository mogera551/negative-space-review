// E9: (1) progress の刻み(64 KiB ごと、単調増加、最後が total、done の前)を色々な大きさで確かめる
//     (2) 既定の再送の待ち時間(100, 200, 400 ms)を実測する
import { serve, readBody, record } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const K = 64 * 1024;
let fail = 0;
const arrivals = [];
const s = await serve(async (req, res) => {
  await readBody(req);
  arrivals.push(Date.now());
  if (fail > 0) {
    fail--;
    res.statusCode = 500;
  }
  res.end();
});
const q = createUploadQueue({ endpoint: s.endpoint, concurrency: 3 });
const ev = record(q);
const sizes = [0, 1, K - 1, K, K + 1, 3 * K, 10 * K + 7, 200 * K + 5];
const ids = sizes.map((n, i) => q.add({ name: `s${i}`, data: new Uint8Array(n) }));
await q.onIdle();
for (let i = 0; i < sizes.length; i++) {
  const mine = ev.filter((e) => e.id === ids[i]);
  const sents = mine.filter((e) => e.type === 'progress').map((e) => e.sent);
  const expected = [0];
  for (let o = K; o < sizes[i]; o += K) expected.push(o);
  if (sizes[i] > 0) expected.push(sizes[i]);
  const ok = JSON.stringify(sents) === JSON.stringify(expected);
  console.log('size', sizes[i], 'events', sents.length, 'match 64KiB steps:', ok, 'last type', mine.at(-1).type);
}

fail = 3;
arrivals.length = 0;
const q2 = createUploadQueue({ endpoint: s.endpoint });
q2.add({ name: 'r', data: new Uint8Array(1) });
await q2.onIdle();
console.log('gaps between attempts (ms):', arrivals.slice(1).map((t, i) => t - arrivals[i]));
await s.close();
