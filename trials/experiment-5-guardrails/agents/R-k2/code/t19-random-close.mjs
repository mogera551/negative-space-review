// 乱数の時刻で close() / signal の中止をし、サーバーの振る舞いも乱数で変える。
// 見ること: 未処理の reject・uncaughtException(到達不能の assert を含む)がないか、
// 'close' はちょうど 1 回か、'close' の後に何も出ないか、'closed' のときに 'message'/'open' が出ないか、
// 'error' の willRetry=false の直後は 'close' か、close() の後にリクエストが増えないか。
import http from 'node:http';
import { createEventStream, delay } from './lib.mjs';

let seed = Number(process.argv[2] ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const problems = [];
process.on('unhandledRejection', (e) => problems.push('unhandledRejection: ' + (e?.name ?? '') + ' ' + (e?.message ?? e)));
process.on('uncaughtException', (e) => { if (!String(e?.message).startsWith('listener-boom')) problems.push('uncaught: ' + (e?.name ?? '') + ' ' + (e?.message ?? e)); });

const behaviors = ['sse-stream', 'sse-end', 'sse-destroy', 's404', 's503', 'text-html', 'hang', 'slow-head', 'redirect', 'sse-retry0'];
let reqCount = 0;
const srv = http.createServer((req, res) => {
  reqCount++;
  const b = new URL(req.url, 'http://x').searchParams.get('b');
  const sse = () => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.flushHeaders(); };
  switch (b) {
    case 'sse-stream': sse(); { const iv = setInterval(() => res.write('id: 1\ndata: x\n\n'), 3); res.on('close', () => clearInterval(iv)); } break;
    case 'sse-end': sse(); res.end('data: a\n\ndata: b\n\n'); break;
    case 'sse-destroy': sse(); res.write('data: a\n\ndata: part'); setTimeout(() => res.socket?.destroy(), 5); break;
    case 's404': res.writeHead(404); res.end('nf'); break;
    case 's503': res.writeHead(503); res.end('busy'); break;
    case 'text-html': res.writeHead(200, { 'content-type': 'text/html' }); res.end('<p>'); break;
    case 'hang': break;
    case 'slow-head': setTimeout(() => { if (!res.destroyed) { sse(); res.write('data: s\n\n'); } }, 15); break;
    case 'redirect': res.writeHead(302, { location: '/?b=sse-end' }); res.end(); break;
    case 'sse-retry0': sse(); res.end('retry: 0\ndata: z\n\n'); break;
  }
});
srv.keepAliveTimeout = 1000;
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/`;

const N = Number(process.argv[3] ?? 300);
const runs = [];
for (let i = 0; i < N; i++) {
  const b = behaviors[Math.floor(rnd() * behaviors.length)];
  const useSignal = rnd() < 0.5;
  const ac = new AbortController();
  const s = createEventStream(`${base}?b=${b}`, { retryMs: Math.floor(rnd() * 5), ...(useSignal ? { signal: ac.signal } : {}) });
  const log = [];
  let closed = false;
  const closer = () => (useSignal ? ac.abort() : s.close());
  const where = Math.floor(rnd() * 6); // 0: タイマー, 1: open の中, 2: message の中, 3: error の中, 4: 同期, 5: マイクロタスク
  const throwIn = rnd() < 0.2;
  s.on('open', () => { log.push(['open', s.readyState]); if (where === 1 && rnd() < 0.5) closer(); if (throwIn) throw new Error('listener-boom'); });
  s.on('message', () => { log.push(['message', s.readyState]); if (where === 2 && rnd() < 0.3) closer(); });
  s.on('error', (e) => { log.push(['error', s.readyState, e.willRetry, e.kind]); if (where === 3 && rnd() < 0.5) closer(); });
  s.on('close', () => { log.push(['close', s.readyState]); closed = true; });
  if (where === 4) closer();
  if (where === 5) queueMicrotask(closer);
  const t = Math.floor(rnd() * 150);
  runs.push({ b, where, log, s, ac, useSignal, done: (async () => { await delay(t); closer(); })() });
  if (runs.length % 10 === 0) await Promise.all(runs.slice(-10).map((r) => r.done));
}
await Promise.all(runs.map((r) => r.done));
const before = reqCount;
await delay(150);
const after = reqCount;

for (const [i, r] of runs.entries()) {
  const L = r.log;
  const closes = L.filter((e) => e[0] === 'close').length;
  if (closes !== 1) problems.push(`run ${i} (${r.b}, where ${r.where}): close count ${closes}`);
  const ci = L.findIndex((e) => e[0] === 'close');
  if (ci !== -1 && ci !== L.length - 1) problems.push(`run ${i} (${r.b}): events after close ${JSON.stringify(L.slice(ci))}`);
  for (const [k, e] of L.entries()) {
    if ((e[0] === 'message' || e[0] === 'open') && e[1] !== 'open') problems.push(`run ${i}: ${e[0]} with state ${e[1]}`);
    if (e[0] === 'error' && e[2] === false && L[k + 1]?.[0] !== 'close') problems.push(`run ${i}: willRetry=false not followed by close ${JSON.stringify(L)}`);
    if (e[0] === 'error' && e[2] === true && e[1] !== 'connecting' && e[1] !== 'closed') problems.push(`run ${i}: retry error state ${e[1]}`);
    if (e[0] === 'error' && e[2] === false && e[1] !== 'closed') problems.push(`run ${i}: close error state ${e[1]}`);
  }
  if (r.s.readyState !== 'closed') problems.push(`run ${i}: final state ${r.s.readyState}`);
}
console.log('runs', N, 'requests after all closed (should be 0):', after - before);
const kinds = {};
for (const r of runs) for (const e of r.log) kinds[e[0]] = (kinds[e[0]] ?? 0) + 1;
console.log('event counts', JSON.stringify(kinds));
console.log('problems', problems.length, problems.slice(0, 10));
srv.closeAllConnections(); srv.close();
process.exit(0);
