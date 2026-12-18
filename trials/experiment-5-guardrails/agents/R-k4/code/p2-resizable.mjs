// サイズを変えられる ArrayBuffer の長さ追従ビューを data に渡し、試行の途中で縮める。
// Content-Length は試行の開始時の長さで送られ、本文は縮んだ長さまでしか書けない。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

process.on('uncaughtException', (e) => console.log('uncaughtException:', e.name, e.message));

const server = http.createServer((req, res) => {
  let n = 0;
  req.on('data', (c) => (n += c.length));
  req.on('end', () => { console.log('server got', n, 'bytes; content-length', req.headers['content-length']); res.writeHead(200); res.end(); });
  req.on('error', () => {});
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}/up`;

// タイムアウトを 1 秒に縮めて観察する(内部の差し替え口)
const q = createUploadQueueWith({ endpoint, retries: 0 }, { ...defaultDeps, timeoutMs: 1000 });
const ab = new ArrayBuffer(256 * 1024, { maxByteLength: 1024 * 1024 });
const data = new Uint8Array(ab); // 長さ追従
let progressCount = 0;
let shrunk = false;
q.on('progress', (e) => {
  progressCount += 1;
  if (progressCount <= 5 || progressCount % 100000 === 0) console.log('progress', e.sent, e.total, '#', progressCount);
  if (!shrunk) { shrunk = true; ab.resize(100 * 1024); console.log('shrunk to', data.byteLength); }
});
q.on('done', (e) => console.log('done'));
q.on('failed', (e) => console.log('failed', e.error.name, e.error.message));
q.add({ name: 'a', data });

// イベントループが回っているかを見る
let ticks = 0;
const iv = setInterval(() => { ticks += 1; }, 100);
const t0 = Date.now();
const r = await Promise.race([q.onIdle().then(() => 'idle'), new Promise((r) => setTimeout(() => r('not idle'), 3000))]);
console.log('result:', r, 'elapsed', Date.now() - t0, 'ms, interval ticks', ticks, 'progress events', progressCount);
clearInterval(iv);
process.exit(0);
