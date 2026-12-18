// 二巡目: 大量の add / cancel の手間(pending.indexOf と splice、shift は O(n))
import { createUploadQueueWith, log } from './lib.mjs';
for (const n of [10000, 40000]) {
  const q = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise(() => {}) });
  q.pause();
  const ids = [];
  let t = performance.now();
  for (let i = 0; i < n; i++) ids.push(q.add({ name: 'f', data: new Uint8Array(1) }));
  const addMs = performance.now() - t;
  t = performance.now();
  for (let i = n - 1; i >= 0; i--) q.cancel(ids[i]); // 末尾から(indexOf が長い)
  const cancelMs = performance.now() - t;
  log('perf', `n=${n} add ${addMs.toFixed(0)}ms cancel-all(from tail) ${cancelMs.toFixed(0)}ms`);
}
process.exit(0);
