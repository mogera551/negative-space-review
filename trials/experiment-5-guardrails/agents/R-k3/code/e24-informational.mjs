// E24: サーバーが 1xx の途中応答(103 Early Hints、頼まれていない 100 Continue)を先に送ってから
// 最終応答(200 / 503)を返したとき、1xx を最終応答と取り違えないか。
import { serve, readBody } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let final = 200;
let count = 0;
const s = await serve(async (req, res) => {
  count++;
  res.writeContinue();
  res.writeEarlyHints({ link: '</a.css>; rel=preload; as=style' });
  await readBody(req);
  res.statusCode = final;
  res.end();
});
for (const f of [200, 503]) {
  final = f;
  count = 0;
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { retryDelay: () => 0 });
  let r = '';
  q.on('done', () => (r = 'done'));
  q.on('failed', (e) => (r = `failed ${e.error.status}`));
  q.add({ name: 'x', data: new Uint8Array(200000) });
  await q.onIdle();
  console.log('final', f, '=>', r, 'sends', count);
}
await s.close();
