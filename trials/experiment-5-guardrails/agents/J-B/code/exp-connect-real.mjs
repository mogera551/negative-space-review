// 本物の「接続中」: Windows では閉じたポートへの接続は SYN を再送して約 2 秒後に ECONNREFUSED になる。
// その間に無通信タイムアウト(300ms)が効くか。使い方: node exp-connect-real.mjs <X|Y|Z>
import { makeQueue, record, idleOr, summarize } from './lib.mjs';
const [P] = process.argv.slice(2);
const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:1/up', retries: 0 }, { timeoutMs: 300 });
const log = record(q);
const t0 = Date.now();
q.add({ name: 'a', data: new Uint8Array(10) });
await idleOr(q, 10000);
console.log(P, 'timeout 300ms。終わるまで', Date.now() - t0, 'ms |', summarize(log));
process.exit(0);
