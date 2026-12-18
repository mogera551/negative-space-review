// リスナーが async 関数で reject したとき(SPEC-50「リスナーが返した Promise は見ない」)の振る舞い
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';
process.on('unhandledRejection', (e) => console.log('unhandledRejection:', e.message));
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => res.end());
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}/up` });
q.on('done', async () => {
  throw new Error('async boom');
});
q.add({ name: 'a', data: new Uint8Array(1) });
await q.onIdle();
console.log('onIdle resolved');
server.close();
