// 長さ追従ビューを試行の途中で伸ばす。Content-Length(試行の開始時の長さ)を超えて本文を書くか。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const reqs = [];
const server = http.createServer((req, res) => {
  const rec = { method: req.method, url: req.url, len: req.headers['content-length'], bytes: 0 };
  reqs.push(rec);
  req.on('data', (c) => (rec.bytes += c.length));
  req.on('end', () => { res.writeHead(200); res.end(); });
});
server.on('clientError', (err, sock) => { reqs.push({ clientError: err.code, raw: String(err.rawPacket?.subarray(0, 20)) }); sock.destroy(); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;

const q = createUploadQueue({ endpoint, retries: 0 });
const ab = new ArrayBuffer(100 * 1024, { maxByteLength: 1024 * 1024 });
const data = new Uint8Array(ab);
data.fill(0x41);
let grown = false;
const ev = [];
q.on('progress', (e) => {
  ev.push(`p ${e.sent}/${e.total}`);
  if (!grown) { grown = true; ab.resize(512 * 1024); new Uint8Array(ab).fill(0x42, 100 * 1024); }
});
q.on('done', () => ev.push('done'));
q.on('failed', (e) => ev.push(`failed ${e.error.name}`));
q.add({ name: 'g', data });
await q.onIdle();
// 2 本目を同じ接続(keep-alive)で送る
q.add({ name: 'second', data: new Uint8Array(10) });
await q.onIdle();
await new Promise((r) => setTimeout(r, 200));
console.log('events:', ev.join(', '));
console.log('server:', JSON.stringify(reqs));
server.closeAllConnections();
server.close();
