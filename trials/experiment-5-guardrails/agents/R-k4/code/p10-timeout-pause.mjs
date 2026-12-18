// p8 (c) の再現と切り分け: サーバは data ごとに 200ms 止めて読む。timeoutMs = 1000。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

const SIZE = Number(process.argv[2] ?? 16) * 1024 * 1024;
let serverBytes = 0, lastServerRead = 0, maxServerGap = 0;
const server = http.createServer((req, res) => {
  req.on('data', (c) => {
    const now = Date.now();
    if (lastServerRead) maxServerGap = Math.max(maxServerGap, now - lastServerRead);
    serverBytes += c.length; lastServerRead = now;
    req.pause(); setTimeout(() => req.resume(), 200);
  });
  req.on('end', () => { res.writeHead(200); res.end(); });
  req.on('error', () => {});
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;
const q = createUploadQueueWith({ endpoint, retries: 0 }, { ...defaultDeps, timeoutMs: 1000 });
let lastProgress = 0, lastSent = 0, maxClientGap = 0, t0 = Date.now();
q.on('progress', (e) => { const now = Date.now(); maxClientGap = Math.max(maxClientGap, now - (lastProgress || t0)); lastProgress = now; lastSent = e.sent; });
q.on('done', () => console.log('done'));
q.on('failed', (e) => {
  const now = Date.now();
  console.log(`failed ${e.error.name}; client sent=${lastSent}/${SIZE}; ms since last progress=${now - lastProgress}; max client gap=${maxClientGap}; server read=${serverBytes}; ms since server last read=${now - lastServerRead}; max server gap=${maxServerGap}`);
});
q.add({ name: 'x', data: new Uint8Array(SIZE) });
await q.onIdle();
console.log('elapsed', Date.now() - t0, 'max client gap', maxClientGap, 'max server gap', maxServerGap);
server.closeAllConnections();
server.close();
