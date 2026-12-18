// 公開の入口(dist/index.js の createUploadQueue)で、unhandledRejection のハンドラーを置かずに動かす。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const status = process.argv[2] ?? '101';
const srv = http.createServer((req) => {
  req.resume();
  req.on('end', () => req.socket.write(`HTTP/1.1 ${status} X\r\nContent-Length: 0\r\n\r\n`));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${srv.address().port}`, concurrency: 1 });
const ev = [];
q.on('done', (e) => ev.push('done'));
q.on('failed', (e) => ev.push('failed'));
q.add({ name: 'a', data: new Uint8Array(10) });
q.add({ name: 'b', data: new Uint8Array(10) });
let resolved = false;
q.onIdle().then(() => (resolved = true));
setTimeout(() => {
  console.log('alive after 1s; events=', JSON.stringify(ev), 'onIdle resolved=', resolved);
  process.exit(0);
}, 1000);
