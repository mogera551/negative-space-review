// E8: 状態コードごとの扱い(送った回数と結果)。retries=2、待ち 0。
// あわせて、2xx の応答本文の途中で接続が切れたとき。
import { serve, readBody } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let mode = 200;
let count = 0;
const s = await serve(async (req, res) => {
  await readBody(req);
  count++;
  if (mode === 'cut') {
    res.writeHead(200, { 'content-length': '100' });
    res.write('partial');
    setTimeout(() => req.socket.destroy(), 10);
    return;
  }
  if (mode === 'slowbody') {
    res.writeHead(200);
    res.write('x');
    setTimeout(() => res.end('y'), 300);
    return;
  }
  res.statusCode = mode;
  if (mode === 301 || mode === 302 || mode === 307) res.setHeader('location', '/elsewhere');
  res.end(mode === 204 || mode === 304 ? undefined : 'body');
});
for (const m of [200, 201, 204, 299, 301, 302, 304, 307, 400, 404, 408, 409, 413, 425, 429, 499, 500, 501, 503, 599, 600, 'cut', 'slowbody']) {
  mode = m;
  count = 0;
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 2 }, { retryDelay: () => 0 });
  let result = '';
  const t0 = Date.now();
  q.on('done', () => (result = 'done'));
  q.on('failed', (e) => (result = `failed ${e.error.name} ${e.error.status ?? e.error.code ?? ''} ${e.error.message}`));
  q.add({ name: 'x', data: new Uint8Array(5) });
  await q.onIdle();
  console.log(String(m).padEnd(8), 'sends', count, result, `(${Date.now() - t0}ms)`);
}
await s.close();
