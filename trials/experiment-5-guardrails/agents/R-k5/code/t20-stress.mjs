// 実際の通信の上で、ランダムな時点で close()/abort を繰り返す。
// 確かめること: 実装の assert(AssertionError)が uncaughtException にならない / unhandledRejection が出ない /
// CLOSED のあとに open/message/error が来ない(F-05 の場合を除くため、リスナーは種類ごとに 1 つ)/ close はちょうど 1 回。
import { serve, sleep, createEventStream } from './util.mjs';

const problems = [];
process.on('uncaughtException', (e) => problems.push(`uncaught: ${e?.name} ${e?.message}`));
process.on('unhandledRejection', (e) => problems.push(`unhandled: ${e?.name} ${e?.message}`));

let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };

const srv = await serve((req, res, n) => {
  const mode = n % 5;
  if (mode === 0) { res.writeHead(503); res.end(); return; }
  if (mode === 1) { setTimeout(() => { if (!res.destroyed) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: late\n\n'); } }, rnd(5)); return; }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  let k = 0;
  const iv = setInterval(() => {
    if (res.destroyed) { clearInterval(iv); return; }
    res.write(`id: ${n}-${k}\nretry: ${rnd(3)}\ndata: ${'x'.repeat(rnd(2000))}\n\n`);
    if (++k > rnd(6)) { clearInterval(iv); if (mode === 2) res.socket?.destroy(); else res.end(); }
  }, 1);
});

let violations = 0, runs = 0, closeCounts = {};
for (let i = 0; i < 300; i++) {
  runs++;
  const ac = new AbortController();
  const s = createEventStream(`${srv.base}/`, { retryMs: rnd(3), signal: ac.signal });
  let closedSeen = false, closes = 0, failError = false;
  const how = rnd(4);
  const after = (t) => {
    if (s.readyState === 'closed' && t !== 'close') {
      // 接続の失敗の error(SPEC-62 の例外)だけは許す
      if (t === 'error' && !failError) { failError = true; return; }
      violations++;
      problems.push(`event ${t} after closed (run ${i})`);
    }
  };
  s.on('open', () => { after('open'); if (how === 0 && rnd(4) === 0) s.close(); });
  s.on('message', () => { after('message'); if (how === 1 && rnd(10) === 0) s.close(); });
  s.on('error', (e) => { if (s.readyState === 'closed' && e.kind !== 'http-status' && e.kind !== 'content-type') { violations++; problems.push(`non-fail error after closed: ${e.kind}`); } else after('error'); if (how === 2 && rnd(5) === 0) ac.abort(); });
  s.on('close', () => { closes++; closedSeen = true; });
  await sleep(rnd(40));
  if (rnd(2)) s.close(); else ac.abort();
  await sleep(5);
  closeCounts[closes] = (closeCounts[closes] ?? 0) + 1;
  if (s.readyState !== 'closed') problems.push(`not closed after close (run ${i})`);
}
await sleep(100);
console.log(`runs ${runs}, server requests ${srv.requests.length}, close count histogram ${JSON.stringify(closeCounts)}, violations ${violations}`);
console.log('problems:', problems.slice(0, 10), 'total', problems.length);
await srv.stop();
