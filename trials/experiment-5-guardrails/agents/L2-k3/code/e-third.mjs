// 三巡目: 非 2xx の応答本文が終わらないとき / 2xx の本文が途中で FIN になるとき / chunked が途中で終わるとき
import http from 'node:http';
import { Q, createUploadQueueWith, server, tcp, sleep, log, record, within, bytes } from './lib.mjs';
const busy = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
const T = {};

// Y-1: 503 のヘッダーの後、本文が止まる(終わらない)。送り直すごとに接続が残るか
T.stall503 = async () => {
  const s = await server((req, res) => { res.writeHead(503, { 'content-length': '100' }); res.write('x'); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 3 }, { timeoutMs: 500, retryDelay: () => 10 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) });
  const t0 = Date.now();
  await q.onIdle();
  log('Y-1 stall503', 'failed in', Date.now() - t0, 'ms', JSON.stringify(ev.filter((e) => e[0] !== 'progress')), `agent-busy=${busy()} server-open=${s.openSockets()}`);
  for (const t of [1000, 3000]) { await sleep(t); log('Y-1 stall503', `+${t}ms agent-busy=${busy()} server-open=${s.openSockets()}`); }
  await s.close();
};
// Y-1 対照: 503 の本文を最後まで送る
T.full503 = async () => {
  const s = await server((req, res) => { res.writeHead(503, { 'content-length': '1' }); res.end('x'); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 3 }, { timeoutMs: 500, retryDelay: () => 10 });
  record(q); q.add({ name: 'a', data: bytes(10) });
  await q.onIdle(); await sleep(1000);
  log('Y-1c full503', `agent-busy=${busy()} server-open=${s.openSockets()}`);
  await s.close();
};
// Y-2: 503 のヘッダーの後、本文が流れ続ける
T.trickle503 = async () => {
  const s = await server((req, res) => { res.writeHead(503); const t = setInterval(() => res.write('.'), 100); res.on('close', () => clearInterval(t)); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 3 }, { timeoutMs: 500, retryDelay: () => 10 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) });
  await q.onIdle();
  log('Y-2 trickle503', JSON.stringify(ev.filter((e) => e[0] !== 'progress')), `agent-busy=${busy()} server-open=${s.openSockets()}`);
  await sleep(2000);
  log('Y-2 trickle503', `+2000ms agent-busy=${busy()} server-open=${s.openSockets()}`);
  await s.close();
};
// Y-3: 2xx で Content-Length より短いまま FIN
T.shortFin = async () => {
  const t = await tcp((c) => { c.once('data', () => c.end('HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\nabc')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 500 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) });
  log('Y-3 shortFin', 'onIdle', await within(q.onIdle(), 3000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};
// Y-4: 2xx chunked で終端の 0 チャンクなしに FIN
T.chunkFin = async () => {
  const t = await tcp((c) => { c.once('data', () => c.end('HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 500 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) });
  log('Y-4 chunkFin', 'onIdle', await within(q.onIdle(), 3000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};
// Y-5: HTTP/1.0、長さなしで close まで本文
T.http10 = async () => {
  const t = await tcp((c) => { c.once('data', () => c.end('HTTP/1.0 200 OK\r\n\r\nbody until close')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 500 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) });
  log('Y-5 http10', 'onIdle', await within(q.onIdle(), 3000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};
// Y-6: 応答の後に余計なバイト(2 つ目の応答)が来る
T.extraBytes = async () => {
  const t = await tcp((c) => { c.once('data', () => c.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nokHTTP/1.1 500 X\r\nContent-Length: 0\r\n\r\n')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0, concurrency: 1 }, { timeoutMs: 500 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(10) }); q.add({ name: 'b', data: bytes(10) });
  log('Y-6 extra', 'onIdle', await within(q.onIdle(), 3000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};
// Y-7: 公開 API: 早い 503(本文を読まずに返す)で送り直すと、接続が試行ごとに増えるか
T.early503 = async () => {
  const srv = http.createServer((req, res) => { req.on('error', () => {}); res.statusCode = 503; res.end('x'); });
  srv.keepAliveTimeout = 0; srv.requestTimeout = 0; srv.headersTimeout = 0;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const q = Q.createUploadQueue({ endpoint: `http://127.0.0.1:${srv.address().port}/up`, retries: 3, concurrency: 1 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(4 * 1024 * 1024) });
  await q.onIdle();
  log('Y-7 early503', JSON.stringify(ev.filter((e) => e[0] !== 'progress')), `agent-busy=${busy()}`);
  srv.closeAllConnections(); srv.close();
};

const only = process.argv[2];
for (const [k, f] of Object.entries(T)) {
  if (only && !only.split(',').includes(k)) continue;
  try { await f(); } catch (e) { log(k, 'THREW', e?.stack ?? e); }
}
process.exit(0);
