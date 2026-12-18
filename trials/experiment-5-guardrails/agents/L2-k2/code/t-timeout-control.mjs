// I-1 の対照: 条件を 1 つだけ変える。B と同じ受信中の無通信だが、250 秒ごとにコメント行 ":\n" を送る
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
let hits = 0;
const server = http.createServer((req, res) => {
  hits++; log('request', hits);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.flushHeaders();
  const iv = setInterval(() => { res.write(':\n'); log('sent comment'); }, 250000);
  res.on('close', () => clearInterval(iv));
});
server.headersTimeout = 0; server.requestTimeout = 0; server.keepAliveTimeout = 0; server.timeout = 0;
server.listen(0, () => {
  const s = createEventStream(`http://127.0.0.1:${server.address().port}/`, { retryMs: 1000 });
  s.on('open', () => log('open'));
  s.on('error', (e) => log('error', e.kind, e.message));
  setTimeout(() => { log('done', { hits, state: s.readyState }); process.exit(0); }, 330000);
});
