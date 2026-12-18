// E26b: 5xx のヘッダーだけ送って応答本文が止まったとき、failed / 再送の後に、
// その接続が無通信タイムアウト(ここでは 300 ms)で閉じられるか(F-1 のように残らないか)。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const s = await serve(async (req, res) => {
  await readBody(req);
  res.writeHead(503, { 'content-length': '10' });
  res.flushHeaders();
});
s.server.keepAliveTimeout = 0;
s.server.requestTimeout = 0;
s.server.headersTimeout = 0;
const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { timeoutMs: 300, retryDelay: () => 0 });
q.on('failed', (e) => console.log('failed', e.error.status));
q.add({ name: 'x', data: new Uint8Array(10) });
await q.onIdle();
console.log('onIdle 直後の開いた接続', s.openConns());
await sleep(1000);
console.log('1 秒後の開いた接続', s.openConns());
await s.close();
