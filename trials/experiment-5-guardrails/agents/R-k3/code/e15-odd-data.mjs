// E15: 変わった Uint8Array(SharedArrayBuffer 上、長さ追従の resizable ArrayBuffer 上)を送れるか
import { serve, readBody, record } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const got = [];
const s = await serve(async (req, res) => {
  const b = await readBody(req);
  got.push(`${req.url} len=${req.headers['content-length']} body=${b.length}`);
  res.end();
});
const q = createUploadQueue({ endpoint: s.endpoint });
const ev = record(q);
const sab = new Uint8Array(new SharedArrayBuffer(100000));
const rab = new ArrayBuffer(10, { maxByteLength: 100 });
const tracking = new Uint8Array(rab);
q.add({ name: 'sab', data: sab });
q.add({ name: 'resizable', data: tracking });
await q.onIdle();
console.log(got, ev.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type));
await s.close();
