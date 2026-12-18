// add の件数に対する時間の伸び方。送信は返事をしないサーバーに向け、枠は埋まったまま。
// 使い方: node exp-perf.mjs <X|Y|Z> <n> [same]  (same のときは concurrency 2 で枠を 1 つ空けておく)
import { makeQueue, rawServer } from './lib.mjs';
const [P, nArg, same] = process.argv.slice(2);
const srv = await rawServer(() => {});
const q = await makeQueue(P, { endpoint: srv.url, concurrency: same ? 2 : 1 }, { timeoutMs: 600000 });
const n = Number(nArg);
const t0 = performance.now();
for (let i = 0; i < n; i++) {
  q.add({ name: same ? 'same' : `f${i}`, data: new Uint8Array(1) });
  if (i % 1000 === 999) await Promise.resolve(); // マイクロタスク(pump)を流す
}
await new Promise((r) => setImmediate(r));
console.log(P, same ? 'same-name' : 'distinct', 'n =', n, 'ms =', (performance.now() - t0).toFixed(0));
srv.close();
process.exit(0);
