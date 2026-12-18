// E2: 大きな本文の途中でサーバーが 413(送り直さない失敗)や 503(送り直す失敗)を返したとき、
// 送信側の要求が終わらされず(end も destroy もされず)接続が残り続けるか。
import { serve, record, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const status = Number(process.argv[2] ?? 413);
let n = 0;
const s = await serve((req, res) => {
  n++;
  req.pause(); // 本文を読まない(大きすぎるので断る、という想定)
  res.statusCode = status;
  res.end('no');
});

const queue = createUploadQueue({ endpoint: s.endpoint, retries: 1 });
const ev = record(queue);
queue.add({ name: 'big', data: new Uint8Array(32 * 1024 * 1024) });
const t0 = Date.now();
await queue.onIdle();
console.log('status', status, 'requests', n, 'onIdle after', Date.now() - t0, 'ms', ev.filter((e) => e.type !== 'progress'));
for (const wait of [1000, 10000, 20000, 5000]) {
  await sleep(wait);
  console.log(`t=${Date.now() - t0}ms open conns (server side):`, s.openConns());
}
await s.close();
