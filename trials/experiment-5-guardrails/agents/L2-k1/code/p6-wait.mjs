// 待ちの出口、リスナーの例外、少しずつ読む相手。case 名を引数で選ぶ。
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const c = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const okServer = async (handler) => {
  const s = http.createServer(handler ?? ((req, res) => { req.resume(); req.on('end', () => res.end()); }));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { s, url: `http://127.0.0.1:${s.address().port}` };
};

if (c === 'C-01' || c === 'C-05' || c === 'C-05ctl') {
  // リスナーの同期例外(C-01)・async リスナーの reject(C-05)。公開の入口で、ハンドラーなし
  const { s, url } = await okServer();
  const q = createUploadQueue({ endpoint: url });
  const calls = [];
  if (c === 'C-01') q.on('done', () => { throw new Error('sync listener error'); });
  if (c === 'C-05') q.on('done', async () => { throw new Error('async listener error'); });
  if (c === 'C-05ctl') q.on('done', async () => {});
  q.on('done', () => calls.push('second listener'));
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  console.log('onIdle resolved; calls=', calls);
  await sleep(200);
  console.log('still alive');
  s.close();
} else if (c === 'W-17') {
  // 一時停止中の onIdle: resume も cancel もしなければ出口はない。cancel で抜けられる
  const { s, url } = await okServer();
  const q = createUploadQueue({ endpoint: url });
  q.pause();
  const id = q.add({ name: 'a', data: new Uint8Array(1) });
  let st = 'pending';
  q.onIdle().then(() => (st = 'resolved'));
  await sleep(1000);
  console.log('after 1s paused:', st);
  q.cancel(id);
  await sleep(10);
  console.log('after cancel:', st);
  s.close();
} else if (c === 'F-34') {
  // 再送待ち中に利用者が何もしなくても、プロセスは終わるまで引き留められるか
  const { s, url } = await okServer((req, res) => { req.resume(); req.on('end', () => res.writeHead(503).end()); });
  const q = createUploadQueue({ endpoint: url, retries: 3 });
  const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.on('failed', () => console.log('failed after', Date.now() - t0, 'ms'));
  s.unref();
  process.on('exit', () => console.log('process exit after', Date.now() - t0, 'ms'));
} else if (c === 'P-12' || c === 'P-12ctl') {
  // 少しずつ読む相手: 200 ms ごとに 20 ms だけ読む。試行の時間切れ(差し込み口で 300 ms)は来るか
  const { createQueueWith, defaultInternals } = await import('../target/dist/queue.js');
  const { createHttpTransport } = await import('../target/dist/transport.js');
  const { s, url } = await okServer((req, res) => {
    if (c === 'P-12ctl') { req.pause(); return; }
    req.pause();
    const t = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 20); }, 200);
    req.on('end', () => { clearInterval(t); res.end(); });
    req.on('close', () => clearInterval(t));
  });
  const q = createQueueWith({ endpoint: url, retries: 0 }, { ...defaultInternals(), transport: createHttpTransport({ idleTimeoutMs: 300, chunkSize: 64 * 1024 }) });
  const t0 = Date.now();
  let progress = 0, last = 0;
  q.on('progress', (e) => { progress++; last = e.sent; });
  q.on('failed', (e) => console.log('failed', e.error.name, 'at', Date.now() - t0, 'ms; progress events', progress, 'sent', last));
  q.on('done', () => console.log('done at', Date.now() - t0));
  q.add({ name: 'a', data: new Uint8Array(256 * 1024 * 1024) });
  await sleep(5000);
  console.log('at 5000ms: progress events', progress, 'sent', last, '(idle timeout 300ms)');
  process.exit();
} else if (c === 'C-20' || c === 'C-20ctl') {
  // 重いリスナー: progress のリスナーがイベントループを 600 ms 塞ぐ(時間切れは 300 ms)。サーバーはすぐ 200 を返す
  const { createQueueWith, defaultInternals } = await import('../target/dist/queue.js');
  const { createHttpTransport } = await import('../target/dist/transport.js');
  const { s, url } = await okServer((req, res) => { req.resume(); req.on('end', () => setTimeout(() => res.end(), 50)); });
  const q = createQueueWith({ endpoint: url, retries: 0 }, { ...defaultInternals(), transport: createHttpTransport({ idleTimeoutMs: 300, chunkSize: 64 * 1024 }) });
  let blocked = false;
  q.on('progress', () => { if (!blocked && c === 'C-20') { blocked = true; const e = Date.now() + 600; while (Date.now() < e); } });
  q.on('failed', (e) => console.log('failed', e.error.name));
  q.on('done', () => console.log('done'));
  q.add({ name: 'a', data: new Uint8Array(10) });
  await q.onIdle();
  s.close();
}
