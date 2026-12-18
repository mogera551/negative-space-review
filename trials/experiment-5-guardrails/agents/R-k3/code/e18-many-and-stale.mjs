// E18: (1) concurrency 50 で 300 ファイル。全部 done になるか、サーバー側の同時処理数が 50 を超えないか、本文が正しいか。
//      (2) サーバーの keepAliveTimeout を短くし(30ms)、ちょうど切れる頃に次を送る。
//          古い接続を使い回したときの ECONNRESET が送り直しで救われるか。
import { serve, readBody, record, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

let inFlight = 0;
let max = 0;
let bad = 0;
const s = await serve(async (req, res) => {
  inFlight++;
  max = Math.max(max, inFlight);
  const body = await readBody(req);
  const n = Number(req.url.split('/').pop());
  if (body.length !== n * 37 || body.some((b) => b !== (n & 0xff))) bad++;
  await sleep(Math.floor(Math.random() * 10));
  inFlight--;
  res.end();
});
const q = createUploadQueue({ endpoint: s.endpoint, concurrency: 50 });
const ev = record(q);
for (let i = 0; i < 300; i++) q.add({ name: String(i), data: new Uint8Array(i * 37).fill(i & 0xff) });
await q.onIdle();
console.log('(1) done', ev.filter((e) => e.type === 'done').length, 'failed', ev.filter((e) => e.type === 'failed').length, 'server max in flight', max, 'bad bodies', bad);

const s2 = await serve(async (req, res) => {
  await readBody(req);
  res.end();
});
s2.server.keepAliveTimeout = 30;
let reqs = 0;
s2.server.on('request', () => reqs++);
const q2 = createUploadQueue({ endpoint: s2.endpoint, concurrency: 1 });
const ev2 = record(q2);
for (let i = 0; i < 40; i++) {
  q2.add({ name: `k${i}`, data: new Uint8Array(10) });
  await q2.onIdle();
  await sleep(25 + (i % 10));
}
console.log('(2) done', ev2.filter((e) => e.type === 'done').length, 'failed', ev2.filter((e) => e.type === 'failed').map((e) => e.error), 'server requests', reqs);
await s.close();
await s2.close();
