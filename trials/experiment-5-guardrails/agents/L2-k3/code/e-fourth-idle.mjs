// 四巡目: onIdle に期限を付ける手段がないので、Promise.race で期限を付けて呼び続けると待ち手が溜まるか
import { createUploadQueueWith, log } from './lib.mjs';
const mem = () => Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
const q = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise(() => {}) });
q.pause();
q.add({ name: 'a', data: new Uint8Array(1) });
global.gc?.();
const m0 = mem();
for (let i = 0; i < 1_000_000; i++) await Promise.race([q.onIdle(), Promise.resolve('timeout')]);
global.gc?.();
const m1 = mem();
log('X-09', `1,000,000 回 race で onIdle を呼んだ後: heap ${m0} MiB -> ${m1} MiB`);
// 対照(条件を 1 つだけ変える: 待ち行列が空で onIdle がすぐ解決する)
const q2 = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise(() => {}) });
global.gc?.();
const m2 = mem();
for (let i = 0; i < 1_000_000; i++) await Promise.race([q2.onIdle(), Promise.resolve('timeout')]);
global.gc?.();
log('X-09 control', `空の待ち行列: heap ${m2} MiB -> ${mem()} MiB`);
process.exit(0);
