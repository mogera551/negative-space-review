// E5: 再送待ちから戻る順番。pause 中に再送待ちが複数あるとき、resume 後の順はどうなるか。
// また FIFO(追加順)との関係。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const seen = [];
const fails = new Set(['a', 'b']);
const s = await serve(async (req, res) => {
  await readBody(req);
  const name = req.url.split('/').pop();
  seen.push(name);
  if (fails.has(name)) {
    fails.delete(name);
    res.statusCode = 503;
  }
  res.end();
});
// concurrency 1。a と b が 1 回ずつ 503。
const queue = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1 }, { retryDelay: () => 20 });
for (const n of ['a', 'b', 'c', 'd']) queue.add({ name: n, data: new Uint8Array(1) });
await queue.onIdle();
console.log('concurrency1 送った順:', seen.join(','));

// pause 中に a, b の再送待ちが両方切れたとき
seen.length = 0;
fails.add('a');
fails.add('b');
const q2 = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 2 }, { retryDelay: () => 30 });
for (const n of ['a', 'b', 'c', 'd']) q2.add({ name: n, data: new Uint8Array(1) });
q2.pause();
// 最初の a, b は pause より前にマイクロタスクで始まる? -> pause は同期なので始まらない
await sleep(50);
console.log('pause を add 直後に同期で呼んだとき 50ms 後の到着:', seen.join(',') || '(なし)');
q2.resume();
// a, b が 503 で失敗した直後に pause
while (seen.length < 2) await sleep(1);
q2.pause();
await sleep(200);
console.log('pause 中に送られたもの:', seen.join(','));
q2.resume();
await q2.onIdle();
console.log('最終の送った順:', seen.join(','));
await s.close();
