// 公開の入口(createUploadQueue、既定の 30 秒)で I-2・X-04 を確かめ、P-11・F-23 の対照を取る。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';
import { createQueueWith, defaultInternals } from '../target/dist/queue.js';
const c = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let open = 0, maxOpen = 0;
const mk = async (h) => {
  const s = http.createServer((req, res) => { open++; maxOpen = Math.max(maxOpen, open); req.socket.on('close', () => open--); h(req, res); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${s.address().port}`;
};
if (c === 'I-2direct') {
  const url = await mk((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); setInterval(() => res.write('x'), 50); }); });
  const q = createUploadQueue({ endpoint: url, concurrency: 1 });
  for (const n of ['a', 'b', 'c']) q.add({ name: n, data: new Uint8Array(10) });
  await q.onIdle();
  console.log('onIdle resolved; open=', open);
  await sleep(2000);
  console.log('after 2s open=', open, 'maxOpen=', maxOpen, '(concurrency 1)');
  process.exit();
}
if (c === 'X-04direct') {
  // 1 秒ごとに 102 を送り、32 秒後に 200。既定の時間切れは 30 秒
  const url = await mk((req, res) => { req.resume(); req.on('end', () => { const t = setInterval(() => res.writeProcessing(), 1000); setTimeout(() => { clearInterval(t); res.end(); }, 32000); }); });
  const q = createUploadQueue({ endpoint: url, retries: 0 });
  const t0 = Date.now();
  q.on('done', () => console.log('done at', Date.now() - t0));
  q.on('failed', (e) => console.log('failed', e.error.name, 'at', Date.now() - t0));
  q.add({ name: 'a', data: new Uint8Array(10) });
  await q.onIdle();
  process.exit();
}
if (c === 'P-11ctl') {
  // 対照: 同じ 404 をヘッダーまで送り切る
  const url = await mk((req) => { req.resume(); req.on('end', () => req.socket.end('HTTP/1.1 404 NF\r\nX-a: 1\r\nContent-Length: 0\r\n\r\n')); });
  const q = createUploadQueue({ endpoint: url, retries: 1 });
  let n = 0;
  q.on('progress', (e) => { if (e.sent === 0) n++; });
  q.on('failed', (e) => console.log('failed', e.error.message, 'attempts', n));
  q.add({ name: 'a', data: new Uint8Array(10) });
  await q.onIdle();
  process.exit();
}
if (c === 'F-23ctl') {
  // 対照: name が違えば送信中は min(concurrency, 終わっていない数) = 2
  let started = 0;
  const q = createQueueWith({ endpoint: 'http://h', concurrency: 2 }, { ...defaultInternals(), transport: () => (started++, new Promise(() => {})) });
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'b', data: new Uint8Array(1) });
  console.log('different names: started', started);
  process.exit();
}
