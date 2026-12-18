// リスナーの中からの再入と、同名の順序(SPEC-27, 33, 34, 37)。
import http from 'node:http';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

let uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(`${e.name}: ${e.message}`));
const log = [];
const holds = new Map();
const server = http.createServer((req, res) => {
  log.push(`server start ${req.url}`);
  req.on('data', () => {});
  req.on('end', () => {
    if (req.url.startsWith('/hold')) { holds.set(req.url, () => { res.writeHead(200); res.end(); }); return; }
    res.writeHead(200); res.end();
  });
  req.on('error', () => {});
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;
const deps = { ...defaultDeps, retryDelayMs: () => 5 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. 自分の progress リスナーの中で cancel
{
  const q = createUploadQueueWith({ endpoint }, deps);
  const ev = [];
  let id;
  q.on('progress', (e) => { ev.push(`p ${e.sent}`); q.cancel(id); q.cancel(id); });
  q.on('done', () => ev.push('done'));
  q.on('failed', (e) => { ev.push(`failed ${e.error.name}`); q.cancel(e.id); });
  id = q.add({ name: 'c1', data: new Uint8Array(300 * 1024) });
  await q.onIdle();
  await wait(50);
  console.log('1 cancel in own progress:', ev.join(', '), '| uncaught:', uncaught);
}

// 2. 最後の done リスナーの中で add と onIdle
{
  const q = createUploadQueueWith({ endpoint }, deps);
  const ev = [];
  let added = false;
  let innerIdle;
  q.on('done', (e) => {
    ev.push(`done ${e.id.slice(0, 4)}`);
    if (!added) { added = true; q.add({ name: 'same', data: new Uint8Array(1) }); innerIdle = q.onIdle().then(() => ev.push('innerIdle')); }
  });
  const outer = q.onIdle().then(() => ev.push('outerIdle'));
  q.add({ name: 'same', data: new Uint8Array(1) });
  await Promise.all([outer, (async () => { await wait(300); await innerIdle; })()]);
  console.log('2 add in done listener:', ev.join(', '));
}

// 3. 同名: A(hold) 送信中、B 同名待機。A を取消 → B が A の failed 通知より前に始まるか
{
  log.length = 0;
  const q = createUploadQueueWith({ endpoint, concurrency: 3 }, deps);
  q.on('failed', (e) => log.push(`failed ${e.error.name}`));
  q.on('done', () => log.push('done'));
  const a = q.add({ name: 'hold-x', data: new Uint8Array(10) });
  const b = q.add({ name: 'hold-x', data: new Uint8Array(10) });
  await wait(100);
  log.push('cancel A');
  q.cancel(a);
  await wait(100);
  for (const f of holds.values()) f();
  await q.onIdle();
  console.log('3 same-name after cancel:', log.join(' | '));
}

// 4. 送信中の数を数える: 取消の直後、failed の通知の前に、同じ枠で次が始まるか
{
  log.length = 0; holds.clear();
  const q = createUploadQueueWith({ endpoint, concurrency: 1 }, deps);
  q.on('failed', (e) => log.push(`failed ${e.error.name}`));
  const a = q.add({ name: 'hold-a', data: new Uint8Array(10) });
  q.add({ name: 'hold-b', data: new Uint8Array(10) });
  await wait(100);
  q.cancel(a);
  q.add({ name: 'c', data: new Uint8Array(10) }); // add の pump のマイクロタスク
  await wait(100);
  for (const f of holds.values()) f();
  await q.onIdle();
  console.log('4 slot after cancel:', log.join(' | '));
}

console.log('uncaught total:', uncaught);
server.closeAllConnections();
server.close();
