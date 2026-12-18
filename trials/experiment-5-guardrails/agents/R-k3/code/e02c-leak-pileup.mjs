// E2c: 本文の途中で 4xx/5xx/2xx を返すサーバーに対し、concurrency 1 で 5 ファイル送る。
// 放置された要求の接続が積み上がり、concurrency を超える数の接続が開いたままになることを確かめる。
import { serve, record, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const status = Number(process.argv[2] ?? 413);
let n = 0;
const s = await serve((req, res) => {
  n++;
  req.pause();
  res.statusCode = status;
  res.end('no');
});
s.server.keepAliveTimeout = 0;
s.server.requestTimeout = 0;
s.server.headersTimeout = 0;

const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1, retries: 0 });
const ev = record(queue);
for (let i = 0; i < 5; i++) queue.add({ name: `big${i}`, data: new Uint8Array(16 * 1024 * 1024) });
await queue.onIdle();
console.log('status', status, 'requests', n, 'terminal', ev.filter((e) => e.type !== 'progress').map((e) => e.type).join(','));
await sleep(1000);
console.log('concurrency 1 なのに開いたままの接続数(サーバー側):', s.openConns());
await s.close();
