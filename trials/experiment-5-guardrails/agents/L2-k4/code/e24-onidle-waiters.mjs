// X-09: onIdle() を Promise.race で上限付きにして繰り返すと、解決まで待ちの登録(idleWaiters)が残り続けるか。公開 API。
// 'paused': 1 件・pause 中で 100 万回 / 'control': 空の待ち行列で 100 万回。各 onIdle に then を付け、後で解決数を数える。
import { createUploadQueue } from './lib.mjs';
const mode = process.argv[2] ?? 'paused';
const q = createUploadQueue({ endpoint: 'http://127.0.0.1:9', retries: 0 });
q.on('failed', () => {});
let id;
if (mode === 'paused') { q.pause(); id = q.add({ name: 'a', data: new Uint8Array(1) }); }
global.gc(); const b = process.memoryUsage().heapUsed;
let resolved = 0;
for (let i = 0; i < 1e6; i++) { const p = q.onIdle(); p.then(() => resolved++); await Promise.race([p, Promise.resolve('timeout')]); }
global.gc(); const a = process.memoryUsage().heapUsed;
const resolvedBefore = resolved;
if (id) q.cancel(id);
await new Promise((r) => setTimeout(r, 300));
console.log(mode, 'heap +', ((a - b) / 1048576).toFixed(1), 'MiB; resolved before cancel', resolvedBefore, '; after cancel', resolved);
process.exit(0);
