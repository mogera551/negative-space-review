// onIdle を Promise.race で諦めることを繰り返したときのヒープの増え方
// 使い方: node --expose-gc exp-idleleak.mjs <X|Y|Z> [回数]
import { makeQueue } from './lib.mjs';
const [P, nArg = '100000'] = process.argv.slice(2);
const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:1/' });
q.pause();
q.add({ name: 'a', data: new Uint8Array(1) });
await new Promise((r) => setTimeout(r, 100));
global.gc();
const before = process.memoryUsage().heapUsed;
for (let i = 0; i < Number(nArg); i++) {
  await Promise.race([q.onIdle(), Promise.resolve()]);
}
global.gc();
const after = process.memoryUsage().heapUsed;
console.log(P, 'onIdle を', nArg, '回 race で諦めた後のヒープ増分(MB):', ((after - before) / 1e6).toFixed(2));
// q を最後まで生かしておく(生かさないと待ち行列ごと回収されて測れない)
q.resume();
process.exit(0);
