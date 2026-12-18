// (a) 既定の再送間隔(SPEC-30): 500ms, 1000ms, 2000ms(retries 既定 3)
// (b) 応答を返さないサーバ → TimeoutError(SPEC-29)。timeoutMs を 300ms に縮めて測る
// (c) 本文をゆっくり読むサーバ: 1 塊ごとに数え直すので、全体が timeoutMs を超えてもタイムアウトしない
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

let mode = '503';
const starts = [];
const server = http.createServer((req, res) => {
  starts.push(Date.now());
  if (mode === '503') { req.resume(); req.on('end', () => { res.writeHead(503); res.end(); }); return; }
  if (mode === 'silent') { req.resume(); return; }
  if (mode === 'slow') {
    // 64 KiB ごとに 200ms 止める(全体は 1 秒超)
    req.on('data', () => { req.pause(); setTimeout(() => req.resume(), 200); });
    req.on('end', () => { res.writeHead(200); res.end(); });
  }
});
server.on('connection', (s) => s.setNoDelay(true));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;

{
  const q = createUploadQueue({ endpoint });
  let err;
  q.on('failed', (e) => (err = e.error));
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  const gaps = starts.slice(1).map((t, i) => t - starts[i]);
  console.log('(a) attempts', starts.length, 'gaps(ms)', gaps, 'error', err.name, err.status, err.message);
}
{
  mode = 'silent'; starts.length = 0;
  const q = createUploadQueueWith({ endpoint, retries: 1 }, { ...defaultDeps, timeoutMs: 300, retryDelayMs: () => 10 });
  let err;
  q.on('failed', (e) => (err = e.error));
  const t0 = Date.now();
  q.add({ name: 'b', data: new Uint8Array(10) });
  await q.onIdle();
  console.log('(b) attempts', starts.length, 'elapsed', Date.now() - t0, 'error', err.name, err.message);
}
{
  mode = 'slow'; starts.length = 0;
  const q = createUploadQueueWith({ endpoint, retries: 0 }, { ...defaultDeps, timeoutMs: 1000 });
  const ev = [];
  q.on('done', () => ev.push('done'));
  q.on('failed', (e) => ev.push(`failed ${e.error.name}`));
  const t0 = Date.now();
  q.add({ name: 'c', data: new Uint8Array(16 * 1024 * 1024) });
  await q.onIdle();
  console.log('(c) elapsed', Date.now() - t0, ev.join(','));
}
server.closeAllConnections();
server.close();
