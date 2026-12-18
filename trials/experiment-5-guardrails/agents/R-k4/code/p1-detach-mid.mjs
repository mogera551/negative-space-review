// 試行の途中(1 塊目を書いた後)で data の ArrayBuffer を切り離すと、どうなるか。
// SPEC-26 / Q2-07 は「試行を始める時点」で切り離されていたときだけを決めている。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

process.on('uncaughtException', (e) => {
  console.log('uncaughtException:', e.name, e.message);
});

const server = http.createServer((req, res) => {
  let n = 0;
  req.on('data', (c) => (n += c.length));
  req.on('end', () => { console.log('server got', n, 'bytes'); res.writeHead(200); res.end(); });
  req.on('error', () => {});
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}/up`;

const q = createUploadQueue({ endpoint, retries: 0 });
const data = new Uint8Array(1024 * 1024);
let detached = false;
q.on('progress', (e) => {
  console.log('progress', e.sent, e.total);
  if (!detached) {
    detached = true;
    data.buffer.transfer(); // 切り離す
    console.log('detached; byteLength now', data.byteLength);
  }
});
q.on('done', (e) => console.log('done', e.id));
q.on('failed', (e) => console.log('failed', e.error.name, e.error.message));
q.add({ name: 'a', data });
const r = await Promise.race([q.onIdle().then(() => 'idle'), new Promise((r) => setTimeout(() => r('not idle after 3s'), 3000))]);
console.log('result:', r);
server.closeAllConnections();
server.close();
process.exit(0);
