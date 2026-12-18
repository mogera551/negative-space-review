// E26: 応答の途中で止まったときに無通信タイムアウトが効くか。
//  (a) 2xx のヘッダーを送ったあと、応答本文を送らずに止まる
//  (b) 2xx の応答本文を少し送ったあと止まる(Content-Length より短いまま)
//  (c) 5xx のヘッダーを送ったあと、応答本文を送らずに止まる(実装は 2xx 以外ならすぐ失敗にする)
// timeoutMs 300、retries 1、待ち 0。止まったまま終わらなければ 5 秒で打ち切る。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let mode = 'a';
let count = 0;
const s = await serve(async (req, res) => {
  await readBody(req);
  count++;
  if (mode === 'a') {
    res.writeHead(200, { 'content-length': '10' });
    res.flushHeaders();
  } else if (mode === 'b') {
    res.writeHead(200, { 'content-length': '10' });
    res.write('abc');
  } else {
    res.writeHead(503, { 'content-length': '10' });
    res.flushHeaders();
  }
  // そのまま止まる
});
for (const m of ['a', 'b', 'c']) {
  mode = m;
  count = 0;
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { timeoutMs: 300, retryDelay: () => 0 });
  let r = '(まだ終わらない)';
  q.on('done', () => (r = 'done'));
  q.on('failed', (e) => (r = `failed ${e.error.name} ${e.error.status ?? e.error.code ?? ''}`));
  q.add({ name: 'x', data: new Uint8Array(10) });
  const t0 = Date.now();
  const res = await Promise.race([q.onIdle().then(() => 'idle'), sleep(5000).then(() => 'stuck')]);
  console.log(`(${m})`, res, r, 'sends', count, `${Date.now() - t0}ms`);
}
await s.close();
