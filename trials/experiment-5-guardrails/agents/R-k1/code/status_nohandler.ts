// 本物のサーバーで、状態コード 101 / 600 / 999 / 早い 413 などへの振る舞いを見る
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

if (process.argv[4] !== "nohandler") process.on('unhandledRejection', (e) => {
  console.log('UNHANDLED REJECTION:', (e as Error).name, (e as Error).message);
});
if (process.argv[4] !== "nohandler") process.on('uncaughtException', (e) => {
  console.log('UNCAUGHT:', (e as Error).name, (e as Error).message);
});

const mode = process.argv[2] ?? '600';
let count = 0;
const server = http.createServer((req, res) => {
  count++;
  if (mode === 'early413') {
    res.writeHead(413).end('too large');
    return;
  }
  if (mode === 'early503') {
    res.writeHead(503).end('busy');
    return;
  }
  req.resume();
  req.on('end', () => {
    res.writeHead(Number(mode));
    res.end();
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const size = Number(process.argv[3] ?? '10');
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up`, retries: 1 });
q.on('done', (e) => console.log('done', e.id.slice(0, 8)));
q.on('failed', (e) => console.log('failed', e.error.name, (e.error as NodeJS.ErrnoException).code ?? '', e.error.message, JSON.stringify(e.error.cause)));
q.add({ name: 'f', data: new Uint8Array(size) });
const t0 = Date.now();
const timer = setTimeout(() => {
  console.log('onIdle not resolved after 8s; attempts =', count);
  process.exit(0);
}, 8000);
await q.onIdle();
clearTimeout(timer);
console.log('idle after', Date.now() - t0, 'ms; attempts =', count);
server.close();
