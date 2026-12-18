// 本文をゆっくり(ただし止まらずに)読むサーバで、無通信タイムアウト(SPEC-29)が誤って鳴るかを確かめる。
// 本文をソケットに渡し終えた後は、カーネルの送信バッファに残った分をサーバが読む間、
// クライアント側には「進み」が見えない。その間にタイムアウトが鳴る。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

const TIMEOUT = Number(process.argv[2] ?? 1000);
const SIZE = Number(process.argv[3] ?? 16) * 1024 * 1024;
let serverBytes = 0;
let lastServerRead = 0;
const server = http.createServer((req, res) => {
  // 100ms ごとに 32 KiB だけ読む(およそ 320 KiB/s、途切れずに進む)
  req.pause();
  const iv = setInterval(() => {
    let c;
    let got = 0;
    while (got < 32 * 1024 && (c = req.read()) !== null) { got += c.length; }
    if (got > 0) { serverBytes += got; lastServerRead = Date.now(); }
  }, 100);
  req.on('end', () => { clearInterval(iv); res.writeHead(200); res.end(); });
  req.on('close', () => clearInterval(iv));
  req.on('error', () => {});
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;

const q = createUploadQueueWith({ endpoint, retries: 0 }, { ...defaultDeps, timeoutMs: TIMEOUT });
let lastProgress = 0;
let lastSent = 0;
q.on('progress', (e) => { lastProgress = Date.now(); lastSent = e.sent; });
q.on('done', () => console.log('done'));
q.on('failed', (e) => {
  const now = Date.now();
  console.log(`failed ${e.error.name}; client sent(handed to socket)=${lastSent}/${SIZE}; ms since last progress=${now - lastProgress}; server read so far=${serverBytes}; ms since server last read=${now - lastServerRead}`);
});
const t0 = Date.now();
q.add({ name: 'x', data: new Uint8Array(SIZE) });
await q.onIdle();
console.log('elapsed', Date.now() - t0);
server.closeAllConnections();
server.close();
