// X-09: SPEC-38 は「上限が要る呼び出し側は Promise.race や AbortSignal.timeout() と組み合わせる」と書く。
// pause したまま、Promise.race(onIdle, すぐ終わる Promise) を繰り返すと、idleWaiters が解決まで溜まり続けるか。公開 API。
// mode 'paused': 待ち行列にファイル 1 件・pause 中 / 'control': 空の待ち行列(onIdle は即解決)
import { createUploadQueue } from './lib.mjs';
const mode = process.argv[2] ?? 'paused';
const q = createUploadQueue({ endpoint: 'http://127.0.0.1:9' });
if (mode === 'paused') { q.pause(); q.add({ name: 'a', data: new Uint8Array(1) }); }
global.gc?.();
const before = process.memoryUsage().heapUsed;
const N = 1_000_000;
for (let i = 0; i < N; i++) {
  await Promise.race([q.onIdle(), Promise.resolve('timeout')]);
}
global.gc?.();
const after = process.memoryUsage().heapUsed;
console.log(mode, `after ${N} raced onIdle() calls: heap +${((after - before) / 1048576).toFixed(1)} MiB`);
process.exit(0);
