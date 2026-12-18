// keep-alive の接続をサーバが閉じるのと、次の要求での使い回しが重なると、失敗(ECONNRESET)になるか。
// サーバの keepAliveTimeout を 50ms にし、待ち時間を 40〜60ms で振って、retries 0 で 200 回送る。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const server = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
server.keepAliveTimeout = 50;
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}`, retries: 0, concurrency: 1 });
const fails = {};
q.on('failed', (e) => { const k = `${e.error.name}/${e.error.code}`; fails[k] = (fails[k] ?? 0) + 1; });
for (let i = 0; i < 200; i += 1) {
  q.add({ name: `f${i}`, data: new Uint8Array(10) });
  await q.onIdle();
  await new Promise((r) => setTimeout(r, 40 + (i % 21)));
}
console.log('failures with retries 0 out of 200:', fails);
server.closeAllConnections();
server.close();
