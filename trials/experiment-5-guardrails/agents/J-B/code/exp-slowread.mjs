// サーバーが本文を少しずつ(250ms ごとに 1 回だけ)読み続ける。時間切れは 400ms。
// バイトが流れ続けているのに時間切れになるか。
// 使い方: node exp-slowread.mjs <X|Y|Z>
import { makeQueue, rawServer, record, idleOr, summarize } from './lib.mjs';
const [P] = process.argv.slice(2);
const conns = [];
const srv = await rawServer((socket) => {
  const rec = { got: 0, reads: 0, lastReadAt: 0, closedAt: 0, maxGapMs: 0 };
  const t0 = Date.now();
  conns.push(rec);
  socket.on('data', (d) => {
    const now = Date.now() - t0;
    if (rec.reads > 0) rec.maxGapMs = Math.max(rec.maxGapMs, now - rec.lastReadAt);
    rec.got += d.length;
    rec.reads++;
    rec.lastReadAt = now;
    socket.pause();
    setTimeout(() => socket.resume(), 250);
  });
  socket.on('close', () => (rec.closedAt = Date.now() - t0));
});
const q = await makeQueue(P, { endpoint: srv.url, retries: 0 }, { timeoutMs: 400 });
const log = record(q);
q.add({ name: 'a', data: new Uint8Array(32 * 1024 * 1024) });
const resolved = await idleOr(q, 20000);
console.log(JSON.stringify({ P, resolved, conns }));
console.log(summarize(log).slice(0, 400));
srv.close();
process.exit(0);
