// 同名 A・B。A の本文をサーバが受け取り終え、保存の処理中(応答前)に A を取消。
// B がいつ始まるか、サーバ側で A の処理が終わる(保存する)のと B の保存の順序はどうなるか。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const log = [];
const t0 = Date.now();
const stamp = (s) => log.push(`${String(Date.now() - t0).padStart(4)}ms ${s}`);
let store = null;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString();
    stamp(`server: body complete ${body}`);
    // 保存に 300ms かかるサーバ(接続が切れても保存は続ける)
    setTimeout(() => { store = body; stamp(`server: stored ${body}`); if (!res.destroyed) { res.writeHead(200); res.end(); } }, body === 'A' ? 300 : 10);
  });
  req.socket.on('close', () => stamp('server: a connection closed'));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}`, concurrency: 2 });
q.on('failed', (e) => stamp(`client: failed ${e.error.name}`));
q.on('done', () => stamp('client: done'));
const a = q.add({ name: 'same', data: Buffer.from('A') });
q.add({ name: 'same', data: Buffer.from('B') });
await new Promise((r) => setTimeout(r, 100));
stamp('client: cancel(A)');
q.cancel(a);
await q.onIdle();
await new Promise((r) => setTimeout(r, 500));
console.log(log.join('\n'));
console.log('final stored content:', store);
server.closeAllConnections();
server.close();
