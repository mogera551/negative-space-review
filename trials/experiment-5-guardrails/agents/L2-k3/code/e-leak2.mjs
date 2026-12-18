// X-01 / X-02 続き: サーバー側の期限を切ったとき、早い応答の後の接続がいつまで残るか
// 使い方: node e-leak2.mjs <early403|early200|late403> <timeoutMs|30000=既定> <n> <観測秒>
import http from 'node:http';
import { Q, createUploadQueueWith, sleep, log, record, bytes } from './lib.mjs';
const [mode = 'early403', tms = '1500', nStr = '5', obs = '10'] = process.argv.slice(2);
const timeoutMs = Number(tms), n = Number(nStr);
let open = 0;
const srv = http.createServer((req, res) => {
  req.on('error', () => {});
  if (mode === 'late403') { req.resume(); req.on('end', () => { res.statusCode = 403; res.end('no'); }); return; }
  res.statusCode = mode === 'early200' ? 200 : 403;
  res.end('x');
});
srv.keepAliveTimeout = 0; srv.requestTimeout = 0; srv.headersTimeout = 0; srv.timeout = 0;
srv.on('connection', (c) => { open++; c.on('close', () => open--); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const opts = { endpoint: `http://127.0.0.1:${srv.address().port}/up`, concurrency: 1, retries: 0 };
const q = timeoutMs === 30000 ? Q.createUploadQueue(opts) : createUploadQueueWith(opts, { timeoutMs });
const ev = record(q);
for (let i = 0; i < n; i++) q.add({ name: 'f' + i, data: bytes(4 * 1024 * 1024) });
await q.onIdle();
log(mode, `timeoutMs=${timeoutMs}`, ev.filter((e) => e[0] !== 'progress').map((e) => e[0] + (e[3] ? '/' + e[3] : '')).join(','));
const busy = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
const t0 = Date.now();
for (;;) {
  log(mode, `t+${Math.round((Date.now() - t0) / 1000)}s server-open=${open} agent-busy=${busy()}`);
  if (Date.now() - t0 >= Number(obs) * 1000) break;
  await sleep(Math.min(5000, Number(obs) * 1000 / 4));
}
process.exit(0);
