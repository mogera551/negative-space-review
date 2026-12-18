// (a) 再送待ちの間に pause → 待ちが明けても送り直さない(再送保留)。枠は持ったまま、onIdle は解決しない。resume で送り直す。
// (b) 同時数: concurrency 2 で 6 件、サーバ側の同時処理数の最大
// (c) リスナーが例外 → 残りのリスナーも呼ばれ、例外は uncaughtException に。待ち行列は続く
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';
import { createUploadQueue } from '../target/dist/index.js';

const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(e.message));
let n = 0, active = 0, maxActive = 0;
const log = [];
const server = http.createServer((req, res) => {
  n += 1; active += 1; maxActive = Math.max(maxActive, active);
  log.push(`${Date.now() % 100000} ${req.url}`);
  req.resume();
  req.on('end', () => setTimeout(() => {
    active -= 1;
    if (req.url === '/r' && n === 1) { res.writeHead(503); res.end(); return; }
    res.writeHead(200); res.end();
  }, 50));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

{
  const q = createUploadQueueWith({ endpoint, concurrency: 1 }, { ...defaultDeps, retryDelayMs: () => 200 });
  q.add({ name: 'r', data: new Uint8Array(1) });
  q.add({ name: 'other', data: new Uint8Array(1) });
  let idle = false;
  q.onIdle().then(() => (idle = true));
  await wait(120); // 1 回目は 503 → 再送待ち(200ms)
  q.pause();
  await wait(600);
  console.log('(a) while paused: requests', n, 'idle', idle);
  q.resume();
  await q.onIdle();
  console.log('(a) after resume: requests', n, 'order', log.map((l) => l.split(' ')[1]).join(' '));
}
{
  n = 0; maxActive = 0;
  const q = createUploadQueue({ endpoint });
  for (let i = 0; i < 6; i += 1) q.add({ name: `c${i}`, data: new Uint8Array(1) });
  await q.onIdle();
  console.log('(b) requests', n, 'max concurrent at server', maxActive);
}
{
  const q = createUploadQueue({ endpoint });
  const calls = [];
  q.on('done', () => { calls.push('L1'); throw new Error('boom'); });
  q.on('done', () => calls.push('L2'));
  q.add({ name: 'x1', data: new Uint8Array(1) });
  q.add({ name: 'x2', data: new Uint8Array(1) });
  q.add({ name: 'x3', data: new Uint8Array(1) });
  await q.onIdle();
  await wait(10);
  console.log('(c) calls', calls.join(','), 'uncaught', uncaught);
}
server.closeAllConnections();
server.close();
