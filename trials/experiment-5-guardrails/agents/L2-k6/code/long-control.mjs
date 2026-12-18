// W-04 の対照: long-timeouts.mjs のサーバー B と同じだが、100 秒ごとにコメント行を送る(条件を 1 つだけ変える)
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';
const t0 = Date.now();
const el = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const srv = http.createServer((req, res) => {
  console.log(el(), 'request');
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.flushHeaders();
  const iv = setInterval(() => res.write(':\n\n'), 100000);
  res.on('close', () => clearInterval(iv));
});
srv.keepAliveTimeout = 0; srv.requestTimeout = 0; srv.headersTimeout = 0; srv.timeout = 0;
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const s = createEventStream(`http://127.0.0.1:${srv.address().port}/`, { retryMs: 600000 });
s.on('open', () => console.log(el(), 'open'));
s.on('error', (e) => console.log(el(), 'error', e.code, e.cause?.cause?.code));
setTimeout(() => { console.log(el(), 'END state', s.readyState); s.close(); srv.closeAllConnections(); srv.close(); }, 330000);
