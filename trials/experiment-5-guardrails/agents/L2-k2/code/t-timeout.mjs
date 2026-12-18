// SPEC-28「タイムアウトは置かない」の確かめ: 処理系(undici)の既定の待ち時間で切れるか
// A: ヘッダーを返さないサーバー / B: 200 とヘッダーの後に何も送らないサーバー
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
let hitsA = 0, hitsB = 0;
const server = http.createServer((req, res) => {
  if (req.url === '/a') { hitsA++; log('A request', hitsA); return; } // never respond
  hitsB++; log('B request', hitsB);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.flushHeaders();
  // never write
});
server.headersTimeout = 0; server.requestTimeout = 0; server.keepAliveTimeout = 0; server.timeout = 0;
server.listen(0, () => {
  const port = server.address().port;
  for (const p of ['a', 'b']) {
    const s = createEventStream(`http://127.0.0.1:${port}/${p}`, { retryMs: 1000 });
    s.on('open', () => log(p, 'open'));
    s.on('error', (e) => log(p, 'error', e.kind, e.willRetry, e.message, e.cause?.code ?? e.cause?.cause?.code ?? ''));
  }
  setTimeout(() => { log('done', { hitsA, hitsB }); process.exit(0); }, 330000);
});
