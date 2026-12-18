// 0 バイトのファイルで、ヘッダを受け取った直後に 200 を返す生の TCP サーバ。
// SPEC-35「0 バイトのファイルは、本文を書き終えた時点で { sent: 0, total: 0 } を 1 回出す」が、毎回守られるか(500 回)。
import net from 'node:net';
import { createUploadQueue } from '../target/dist/index.js';

const srv = net.createServer((sock) => {
  let buf = '';
  sock.on('data', (d) => {
    buf += d.toString('latin1');
    while (buf.includes('\r\n\r\n')) {
      buf = buf.slice(buf.indexOf('\r\n\r\n') + 4);
      sock.write('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
    }
  });
  sock.on('error', () => {});
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${srv.address().port}`, concurrency: 4 });
const progress = new Map();
let done = 0;
q.on('progress', (e) => progress.set(e.id, (progress.get(e.id) ?? 0) + 1));
q.on('done', () => (done += 1));
const ids = [];
for (let i = 0; i < 500; i += 1) ids.push(q.add({ name: `z${i}`, data: new Uint8Array(0) }));
await q.onIdle();
const missing = ids.filter((id) => !progress.has(id)).length;
const twice = ids.filter((id) => (progress.get(id) ?? 0) > 1).length;
console.log(`done ${done}/500, progress missing ${missing}, progress more than once ${twice}`);
srv.close();
process.exit(0);
