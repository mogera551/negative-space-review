// E25: F-1 の放置された要求が、送ろうとしたデータ(Uint8Array)を握り続けるか。
// 64 MiB × 4 本を、本文を読まずに 413 を返す(接続は切らない)サーバーに送り、onIdle 後に
// 自分の参照を捨てて GC し、process.memoryUsage().arrayBuffers を見る。
// 比べるために、本文を読み切ってから 200 を返すサーバーでも同じことをする。
// node --expose-gc で動かす。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const MiB = 1024 * 1024;
async function run(early) {
  const s = await serve(async (req, res) => {
    if (early) {
      req.pause();
      res.statusCode = 413;
      res.end();
    } else {
      await readBody(req);
      res.end();
    }
  });
  s.server.keepAliveTimeout = 0;
  s.server.requestTimeout = 0;
  s.server.headersTimeout = 0;
  {
    const q = createUploadQueue({ endpoint: s.endpoint, retries: 0 });
    q.on('failed', () => {});
    for (let i = 0; i < 4; i++) q.add({ name: `f${i}`, data: new Uint8Array(64 * MiB) });
    await q.onIdle();
  }
  await sleep(200);
  globalThis.gc();
  await sleep(50);
  globalThis.gc();
  const ab = Math.round(process.memoryUsage().arrayBuffers / MiB);
  console.log(early ? '途中で 413(放置あり)' : '読み切って 200(放置なし)', '→ GC 後の arrayBuffers', ab, 'MiB, 開いた接続', s.openConns());
  await s.close();
  await sleep(100);
  globalThis.gc();
  console.log('   サーバーを閉じて GC した後', Math.round(process.memoryUsage().arrayBuffers / MiB), 'MiB');
}
await run(false);
await run(true);
