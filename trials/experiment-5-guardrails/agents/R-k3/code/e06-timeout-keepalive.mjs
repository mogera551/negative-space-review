// E6: 接続の再利用(keep-alive)と無通信タイムアウト。
// (1) 同じ接続で多数のファイルを順に送ったとき、警告(MaxListenersExceeded など)や誤ったタイムアウトが出ないか。
// (2) 送り終えたあと、再利用待ちの接続でタイムアウトが残っていないか。
// (3) 本文を読まないサーバーで送信が止まったとき、タイムアウトで失敗するか。
import { serve, readBody, record, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const warnings = [];
process.on('warning', (w) => warnings.push(`${w.name}: ${w.message}`));

const conns = new Set();
const s = await serve(async (req, res) => {
  conns.add(req.socket);
  await readBody(req);
  res.end('ok');
});
const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1, retries: 0 }, { timeoutMs: 200 });
const ev = record(q);
for (let i = 0; i < 30; i++) q.add({ name: `f${i}`, data: new Uint8Array(100) });
await q.onIdle();
console.log('(1) done', ev.filter((e) => e.type === 'done').length, 'failed', ev.filter((e) => e.type === 'failed').length, 'server sockets used', conns.size);
await sleep(400);
q.add({ name: 'after-idle', data: new Uint8Array(100) });
await q.onIdle();
console.log('(2) after idle 400ms:', ev.filter((e) => e.type !== 'progress').slice(-1));
console.log('warnings', warnings);

// (3)
const s2 = await serve((req) => {
  req.pause();
});
const q3 = createUploadQueueWith({ endpoint: s2.endpoint, retries: 1 }, { timeoutMs: 300, retryDelay: () => 0 });
const ev3 = record(q3);
const t0 = Date.now();
q3.add({ name: 'stall', data: new Uint8Array(32 * 1024 * 1024) });
await q3.onIdle();
const p3 = ev3.filter((e) => e.type === 'progress');
console.log('(3) after', Date.now() - t0, 'ms', ev3.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type), 'progress events', p3.length);
await s.close();
await s2.close();
