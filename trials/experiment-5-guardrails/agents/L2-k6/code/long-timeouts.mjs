// W-01 / W-04: サーバーが応答ヘッダーを返さない / 開いたあと何も送らないとき、出口はあるか。
// 実行: node work/long-timeouts.mjs  (最大 ~330 秒)
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';

const t0 = Date.now();
const el = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';

// サーバー A: 要求を受けても何も返さない
const silent = http.createServer((req, res) => { console.log(el(), 'A: request (no response)'); });
// サーバー B: ヘッダーだけ返して本文を送らない
const idle = http.createServer((req, res) => {
  console.log(el(), 'B: request -> headers only');
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.flushHeaders();
});
silent.keepAliveTimeout = 0; silent.requestTimeout = 0; silent.headersTimeout = 0; silent.timeout = 0;
idle.keepAliveTimeout = 0; idle.requestTimeout = 0; idle.headersTimeout = 0; idle.timeout = 0;
await new Promise((r) => silent.listen(0, '127.0.0.1', r));
await new Promise((r) => idle.listen(0, '127.0.0.1', r));

const a = createEventStream(`http://127.0.0.1:${silent.address().port}/`, { retryMs: 600000 });
a.on('open', () => console.log(el(), 'A open'));
a.on('error', (e) => console.log(el(), 'A error', e.code, e.willReconnect, e.cause?.cause?.code ?? e.cause?.code ?? String(e.cause)));
const b = createEventStream(`http://127.0.0.1:${idle.address().port}/`, { retryMs: 600000 });
b.on('open', () => console.log(el(), 'B open'));
b.on('error', (e) => console.log(el(), 'B error', e.code, e.willReconnect, e.cause?.cause?.code ?? e.cause?.code ?? e.cause?.name ?? String(e.cause)));

setTimeout(() => {
  console.log(el(), 'END states', a.readyState, b.readyState);
  a.close(); b.close(); silent.close(); idle.close();
  silent.closeAllConnections(); idle.closeAllConnections();
}, 330000);
