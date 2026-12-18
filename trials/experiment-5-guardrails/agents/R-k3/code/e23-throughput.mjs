// E23: 送信の速さ。256 MiB を部品で送った時間と、http.request で一度に write した時間を比べる(ローカル)。
import http from 'node:http';
import { serve } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const s = await serve((req, res) => {
  let n = 0;
  req.on('data', (c) => (n += c.length));
  req.on('end', () => res.end(String(n)));
});
const data = new Uint8Array(256 * 1024 * 1024);

for (let round = 0; round < 2; round++) {
  let t = performance.now();
  const q = createUploadQueue({ endpoint: s.endpoint });
  let progress = 0;
  q.on('progress', () => progress++);
  q.add({ name: 'big', data });
  await q.onIdle();
  const mine = performance.now() - t;

  t = performance.now();
  await new Promise((resolve, reject) => {
    const req = http.request(`${s.endpoint}/raw`, { method: 'PUT', headers: { 'content-length': data.byteLength } }, (res) => {
      res.resume();
      res.on('end', resolve);
    });
    req.on('error', reject);
    req.end(data);
  });
  const raw = performance.now() - t;
  console.log(`round ${round}: 部品 ${mine.toFixed(0)} ms (progress ${progress} 回) / 一度に write ${raw.toFixed(0)} ms`);
}
await s.close();
