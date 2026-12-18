// E14: 本文を送り終え、サーバーが受け取り終えた後に、
// (1) 応答が遅れて無通信タイムアウトになったとき → 送り直しで同じファイルが 2 回届くか
// (2) 応答待ちの間に cancel() したとき → サーバーは全部受け取っているのに failed(AbortError)になるか
import { serve, readBody, record, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const received = [];
const s = await serve(async (req, res) => {
  const body = await readBody(req);
  received.push(body.length);
  await sleep(received.length === 1 ? 300 : 0); // 1 回目だけ応答を遅らせる
  if (!res.destroyed) res.end('ok');
});
const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { timeoutMs: 100, retryDelay: () => 0 });
const ev = record(q);
q.add({ name: 'x', data: new Uint8Array(1000) });
await q.onIdle();
console.log('(1) server received bodies:', received, 'terminal:', ev.filter((e) => e.type !== 'progress').map((e) => e.type));

received.length = 0;
const s2 = await serve(async (req, res) => {
  const body = await readBody(req);
  received.push(body.length);
  // 応答しない
});
const q2 = createUploadQueueWith({ endpoint: s2.endpoint }, {});
const ev2 = record(q2);
const id = q2.add({ name: 'y', data: new Uint8Array(1000) });
while (received.length === 0) await sleep(5);
console.log('(2) cancel ->', q2.cancel(id), 'server received:', received, 'terminal:', ev2.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type));
await s.close();
await s2.close();
