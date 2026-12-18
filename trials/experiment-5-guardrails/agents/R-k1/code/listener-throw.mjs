// 既定の組み立てで、リスナーが例外を投げたときの振る舞い(SPEC-50, PQ-20)
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';
process.on('uncaughtException', (e) => console.log('uncaughtException:', e.message));
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => res.end());
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}/up` });
const calls = [];
q.on('done', () => {
  calls.push('first');
  throw new Error('boom in listener');
});
q.on('done', () => calls.push('second'));
q.add({ name: 'a', data: new Uint8Array(1) });
await q.onIdle();
console.log('onIdle resolved; listeners called:', calls.join(','));
server.close();
