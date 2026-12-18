// 試行の途中(1 塊目を書いた後)で data の中身を書き換える。SPEC-26「書き換えた場合は、各試行の時点の中身が送られる」
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

let body;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { body = Buffer.concat(chunks); res.writeHead(200); res.end(); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}` });
const data = new Uint8Array(128 * 1024).fill(0x41);
let changed = false;
q.on('progress', () => { if (!changed) { changed = true; data.fill(0x42); } });
q.add({ name: 'm', data });
await q.onIdle();
const count = (b) => body.filter((x) => x === b).length;
console.log(`server body: 'A' x ${count(0x41)}, 'B' x ${count(0x42)} (total ${body.length})`);
server.closeAllConnections();
server.close();
