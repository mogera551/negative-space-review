// 三巡目: 中以上の項目を、公開の入口(dist/index.js の createUploadQueue、既定の 30 秒)で確かめ直す。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';
const c = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
let open = 0, maxOpen = 0;
const mk = async (h) => {
  const s = http.createServer((req, res) => {
    open++; maxOpen = Math.max(maxOpen, open);
    const rec = { url: req.url, headers: req.headers, bytes: 0 };
    log.push(rec);
    req.on('data', (d) => (rec.bytes += d.length));
    req.socket.on('close', () => open--);
    h(req, res, log.length - 1);
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${s.address().port}`;
};
const rec = (q) => { const ev = []; q.on('progress', (e) => ev.push(['p', e.sent])); q.on('done', () => ev.push(['done'])); q.on('failed', (e) => ev.push(['failed', e.error.name, e.error.message])); return ev; };

if (c === 'I-4') {
  // 404 の状態行の後、ヘッダーの途中で止める。retries 0。既定の 30 秒
  const url = await mk((req) => { req.resume(); req.on('end', () => req.socket.write('HTTP/1.1 404 NF\r\nX-a: ')); });
  const q = createUploadQueue({ endpoint: url, retries: 0 });
  const ev = rec(q); const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(10) });
  await q.onIdle();
  console.log('I-4 direct', Date.now() - t0, 'ms', JSON.stringify(ev.filter((e) => e[0] !== 'p')));
}
if (c === 'I-5') {
  const url = await mk((req, res) => { req.pause(); res.writeHead(200); res.flushHeaders(); });
  const q = createUploadQueue({ endpoint: url });
  const ev = rec(q);
  q.add({ name: 'a', data: new Uint8Array(32 * 1024 * 1024) });
  await q.onIdle();
  const p = ev.filter((e) => e[0] === 'p');
  console.log('I-5 direct last two progress', JSON.stringify(p.slice(-2)), 'server received', log[0].bytes, JSON.stringify(ev.filter((e) => e[0] !== 'p')));
}
if (c === 'I-7') {
  // 同じ name 2 つ、concurrency 2。サーバーは 300 ms 後に応答
  const url = await mk((req, res) => { req.resume(); req.on('end', () => setTimeout(() => res.end(), 300)); });
  const q = createUploadQueue({ endpoint: url, concurrency: 2 });
  q.add({ name: 'same', data: new Uint8Array(1) });
  q.add({ name: 'same', data: new Uint8Array(1) });
  await sleep(150);
  const during = log.length;
  await q.onIdle();
  console.log('I-7 direct: requests at 150ms', during, '(min(concurrency 2, 未終了 2) = 2); total', log.length, 'maxOpen', maxOpen);
}
if (c === 'I-8') {
  const url = await mk((req, res) => { req.resume(); req.on('end', () => res.end()); });
  const q = createUploadQueue({ endpoint: url.replace('http://', 'http://user:secret@') });
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  console.log('I-8 direct authorization =', log[0].headers.authorization);
}
if (c === 'X-09') {
  const url = await mk((req, res) => {
    res.writeHead(200); res.flushHeaders(); req.pause();
    const t = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 5); }, 50);
    req.on('end', () => { clearInterval(t); res.end(); });
  });
  const q = createUploadQueue({ endpoint: url, concurrency: 1 });
  for (const n of ['a', 'b', 'c']) q.add({ name: n, data: new Uint8Array(16 * 1024 * 1024) });
  await q.onIdle();
  console.log('X-09 direct: at onIdle open', open, 'maxOpen', maxOpen, 'server bytes', JSON.stringify(log.map((r) => r.bytes)));
  await sleep(1500);
  console.log('X-09 direct: after 1.5s server bytes', JSON.stringify(log.map((r) => r.bytes)));
}
process.exit();
