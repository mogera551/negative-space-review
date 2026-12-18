// done リスナーの中で resume / pause / add を混ぜて呼び、pump が重なっても concurrency を超えないか、
// 到達不能の確かめ(UnreachableError)が出ないかを確かめる。偽の request で、ランダムな順で終わらせる。
import { EventEmitter } from 'node:events';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(`${e.name}: ${e.message}`));
let inflight = 0, maxInflight = 0;
function fakeRequest() {
  const req = new EventEmitter();
  inflight += 1; maxInflight = Math.max(maxInflight, inflight);
  let ended = false;
  req.write = (c, cb) => { setTimeout(() => cb(), Math.random() * 3); return true; };
  req.end = (cb) => {
    setTimeout(() => {
      if (ended) return; ended = true;
      cb?.();
      const res = new EventEmitter(); res.resume = () => res;
      const r = Math.random();
      res.statusCode = r < 0.6 ? 200 : r < 0.8 ? 503 : 404;
      inflight -= 1;
      req.emit('response', res);
    }, Math.random() * 5);
  };
  req.destroy = () => { if (!ended) { ended = true; inflight -= 1; } };
  return req;
}
let seq = 0;
const q = createUploadQueueWith({ endpoint: 'http://127.0.0.1:1/', concurrency: 3, retries: 2 },
  { ...defaultDeps, request: fakeRequest, retryDelayMs: () => Math.random() * 5, createId: () => `id${seq++}` });
const terminal = new Map();
const ids = [];
const onTerm = (id) => terminal.set(id, (terminal.get(id) ?? 0) + 1);
q.on('done', (e) => {
  onTerm(e.id);
  const r = Math.random();
  if (r < 0.2) { q.pause(); q.resume(); }
  else if (r < 0.3) { q.pause(); setTimeout(() => q.resume(), 3); }
  if (ids.length < 3000 && Math.random() < 0.7) ids.push(q.add({ name: `n${ids.length % 7}`, data: new Uint8Array(Math.floor(Math.random() * 3)) }));
  if (Math.random() < 0.2 && ids.length) q.cancel(ids[Math.floor(Math.random() * ids.length)]);
});
q.on('failed', (e) => { onTerm(e.id); if (Math.random() < 0.3) { q.resume(); q.pause(); q.resume(); } });
q.on('progress', (e) => { if (Math.random() < 0.02) q.cancel(e.id); });
for (let i = 0; i < 300; i += 1) ids.push(q.add({ name: `n${i % 7}`, data: new Uint8Array(1) }));
await q.onIdle();
await new Promise((r) => setTimeout(r, 100));
const multi = [...terminal.values()].filter((v) => v !== 1).length;
const missing = ids.filter((id) => !terminal.has(id)).length;
console.log(`ids ${ids.length}, terminal once: ${[...terminal.values()].filter((v) => v === 1).length}, more than once: ${multi}, missing: ${missing}, max in-flight requests: ${maxInflight}, uncaught: ${JSON.stringify(uncaught.slice(0, 3))} (${uncaught.length})`);
