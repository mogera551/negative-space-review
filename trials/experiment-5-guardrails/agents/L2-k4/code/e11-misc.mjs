// F-33 require(esm) / N-28 取消・完了の後にタイマーを残さない(プロセスがすぐ終わる)/ X 性能(待機中が多いときの pump)
import { createRequire } from 'node:module';
import { createUploadQueue, createUploadQueueWith, httpServer, fastDeps, delay } from './lib.mjs';
const out = (...a) => console.log(...a);
const which = process.argv[2];
if (which === 'require') {
  const require = createRequire(import.meta.url);
  try { const m = require('../target/dist/index.js'); out('F-33 require ok, keys', Object.keys(m).join(',')); } catch (e) { out('F-33 require failed', e.code, e.message.slice(0, 80)); }
}
if (which === 'cancel-exit') {
  // 送信中のものを取消 → onIdle → サーバを閉じた後、プロセスはすぐ終わるか(試行のタイムアウトのタイマーが残らないか)
  const srv = await httpServer((req, res) => { req.resume(); });
  const q = createUploadQueue({ endpoint: srv.url });
  const id = q.add({ name: 'a', data: new Uint8Array(10) });
  await delay(50);
  q.cancel(id);
  await q.onIdle();
  await srv.close();
  const t0 = Date.now();
  process.on('exit', () => out('N-28 exited', Date.now() - t0, 'ms after idle'));
}
if (which === 'perf') {
  for (const n of [2000, 8000, 32000]) {
    // 送出時の同期的な例外で即 failed になる request に差し替え、n 件を流す
    const q = createUploadQueueWith({ endpoint: 'http://127.0.0.1:9', concurrency: 2 }, fastDeps({ request: () => { throw new Error('x'); } }));
    q.on('failed', () => {});
    const t0 = Date.now();
    for (let i = 0; i < n; i++) q.add({ name: 'f' + i, data: new Uint8Array(1) });
    await q.onIdle();
    out(`perf n=${n}`, Date.now() - t0, 'ms');
  }
  process.exit(0);
}
