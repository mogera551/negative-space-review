// 件数を増やしたときの処理時間(待ち行列の内部の計算量)を、ネットワークなしで測る。
// request を偽物にして、0 バイトの要求がすぐ 200 で終わるようにする。
import { EventEmitter } from 'node:events';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

function fakeRequest() {
  const req = new EventEmitter();
  req.write = (chunk, cb) => { setImmediate(() => cb()); return true; };
  req.end = (cb) => {
    setImmediate(() => {
      cb?.();
      const res = new EventEmitter();
      res.statusCode = 200;
      res.resume = () => res;
      req.emit('response', res);
    });
  };
  req.destroy = () => {};
  return req;
}

let idSeq = 0;
for (const n of [2000, 4000, 8000, 16000]) {
  const q = createUploadQueueWith({ endpoint: 'http://127.0.0.1:1/', concurrency: 2 }, { ...defaultDeps, request: fakeRequest, createId: () => `id${idSeq++}` });
  const data = new Uint8Array(0);
  const t0 = performance.now();
  for (let i = 0; i < n; i += 1) q.add({ name: `f${i}`, data });
  await q.onIdle();
  console.log(`n=${n}: ${(performance.now() - t0).toFixed(0)} ms`);
}
