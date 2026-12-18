// E2b: E2 と同じだが、サーバー側から接続を切らない(keepAliveTimeout / requestTimeout を無効)。
// 送信側が失敗/成功を出した後、要求を end も destroy もしないため、
// 接続(とソケット)が無通信タイムアウト(30 秒)まで残ることを確かめる。
// 引数: 状態コード(既定 413)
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
s.server.timeout = 0;

const queue = createUploadQueue({ endpoint: s.endpoint, retries: 1 });
const ev = record(queue);
queue.add({ name: 'big', data: new Uint8Array(32 * 1024 * 1024) });
const t0 = Date.now();
await queue.onIdle();
console.log('status', status, 'requests', n, 'onIdle after', Date.now() - t0, 'ms', ev.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type));
for (const wait of [1000, 10000, 15000, 6000]) {
  await sleep(wait);
  console.log(`t=${Date.now() - t0}ms open conns (server side):`, s.openConns());
}
await s.close();
