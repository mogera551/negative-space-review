// F-18 の補足: 取消ではなくタイムアウトで A が failed になった場合も、同名 B が先に保存され、後から A が上書きするか。
// timeoutMs 200、retries 0。サーバは A の保存に 500ms かかる(応答はその後)。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

const log = [];
const t0 = Date.now();
const stamp = (s) => log.push(`${String(Date.now() - t0).padStart(4)}ms ${s}`);
let store = null;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString();
    setTimeout(() => { store = body; stamp(`server: stored ${body}`); if (!res.destroyed) { res.writeHead(200); res.end(); } }, body === 'A' ? 500 : 10);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${server.address().port}`, retries: 0 }, { ...defaultDeps, timeoutMs: 200 });
q.on('failed', (e) => stamp(`client: failed ${e.error.name}`));
q.on('done', () => stamp('client: done'));
q.add({ name: 'same', data: Buffer.from('A') });
q.add({ name: 'same', data: Buffer.from('B') });
await q.onIdle();
await new Promise((r) => setTimeout(r, 700));
console.log(log.join('\n'));
console.log('final stored content:', store);
server.closeAllConnections();
server.close();
