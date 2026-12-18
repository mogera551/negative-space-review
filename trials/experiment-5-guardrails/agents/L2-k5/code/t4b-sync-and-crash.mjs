// (1) X: 同期的に投げる fetch のとき、1 回目の 'error' は createEventStream の中で同期的に配信され、失われるか。
//     対照: 非同期に reject する fetch。
// (2) N-18: uncaughtException の処理がないと、プロセスは落ちるか(子プロセスで確かめる)。
import { spawnSync } from 'node:child_process';
import { createEventStream } from '../target/dist/index.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [label, f] of [
  ['同期に投げる fetch', () => { calls++; throw new TypeError('sync'); }],
  ['対照: reject する fetch', () => { calls++; return Promise.reject(new TypeError('async')); }],
]) {
  var calls = 0;
  globalThis.fetch = f;
  let errors = 0;
  let inCreate = true;
  const origQueue = null;
  const s = createEventStream('http://127.0.0.1:9/', { retryMs: 1000 });
  inCreate = false;
  s.on('error', () => errors++);
  await sleep(50);
  console.log(`${label}: fetch 呼び出し=${calls} 受け取った error=${errors} readyState=${s.readyState}`);
  s.close();
}

const r = spawnSync(process.execPath, ['t4-fakefetch.mjs', 'nullbody'], { env: { ...process.env, uncaught: '1' }, encoding: 'utf8' });
console.log(`N-18 子プロセス(uncaughtException の処理なし): exit=${r.status} stderr先頭=${r.stderr.split('\n').find((l) => l.includes('AssertionError'))}`);
