// W-03 / F-25 / F-46 / P-11: 公開 API(30 秒の既定)で、本文を受け取った後に応答しない相手。retries 0。
// mode 'noresp': 応答しない / 'control': 本文の後に 200 を返す
import { createUploadQueue, httpServer, record } from './lib.mjs';
const mode = process.argv[2] ?? 'noresp';
const srv = await httpServer((req, res) => { req.resume(); if (mode === 'control') req.on('end', () => { res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
const ev = record(q);
const t0 = Date.now();
q.add({ name: 'a', data: new Uint8Array(100) });
await q.onIdle();
console.log('onIdle after', Date.now() - t0, 'ms', JSON.stringify(ev));
await srv.close();
