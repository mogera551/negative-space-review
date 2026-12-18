// 本文を受け取った後、サーバが 102 Processing を 300ms ごとに送り、1500ms 後に 200 を返す。
// timeoutMs を 1000 に縮める。1xx(途中経過の状態行)でタイムアウトが数え直されるか(SPEC-29)。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

let attempts = 0;
const server = http.createServer((req, res) => {
  attempts += 1;
  req.resume();
  req.on('end', () => {
    const iv = setInterval(() => { if (!res.destroyed) res.writeProcessing(); }, 300);
    setTimeout(() => { clearInterval(iv); if (!res.destroyed) { res.writeHead(200); res.end(); } }, 1500);
    res.on('close', () => clearInterval(iv));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${server.address().port}`, retries: 1 }, { ...defaultDeps, timeoutMs: 1000, retryDelayMs: () => 10 });
q.on('done', () => console.log('done'));
q.on('failed', (e) => console.log('failed', e.error.name));
const t0 = Date.now();
q.add({ name: 'p', data: new Uint8Array(10) });
await q.onIdle();
console.log('attempts', attempts, 'elapsed', Date.now() - t0);
server.closeAllConnections();
server.close();
