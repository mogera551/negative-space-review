// 実装は http.request の既定のエージェント(http.globalAgent)を使う。
// アプリが globalAgent.maxSockets = 1 にしていて、別の要求が接続を使っている間、
// 待ち行列の試行はエージェントの中で待たされ、その間も試行のタイムアウト(ここでは 500ms)が進むか。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

http.globalAgent.maxSockets = 1;
const server = http.createServer((req, res) => {
  if (req.url === '/slow-app-request') { setTimeout(() => { res.writeHead(200); res.end(); }, 1500); req.resume(); return; }
  req.resume(); req.on('end', () => { res.writeHead(200); res.end(); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
// アプリの別の要求(1.5 秒かかる)
http.get(`${base}/slow-app-request`, (res) => res.resume());
await new Promise((r) => setTimeout(r, 50));
const q = createUploadQueueWith({ endpoint: base, retries: 0 }, { ...defaultDeps, timeoutMs: 500 });
q.on('done', () => console.log('done'));
q.on('failed', (e) => console.log('failed', e.error.name, '- server never saw the upload request? ', seen === 0));
let seen = 0;
server.on('request', (req) => { if (req.url === '/q') seen += 1; });
const t0 = Date.now();
q.add({ name: 'q', data: new Uint8Array(10) });
await q.onIdle();
console.log('elapsed', Date.now() - t0);
await new Promise((r) => setTimeout(r, 1600));
server.closeAllConnections();
server.close();
