// 四巡目:
// (a) keep-alive の古い接続(サーバーが閉じる直前)を使い回したとき、retries 0 で failed になるか(P-12 を動かす)
// (b) 接続が決まる前に cancel したとき、後から接続が張られて残らないか
import http from 'node:http';
import { Q, createUploadQueueWith, sleep, log, bytes } from './lib.mjs';
const only = process.argv[2];

if (!only || only === 'stale') {
  const ka = Number(process.argv[3] ?? 300);
  let reqs = 0;
  const srv = http.createServer((req, res) => { reqs++; req.resume(); req.on('end', () => res.end('ok')); });
  srv.keepAliveTimeout = ka;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const ep = `http://127.0.0.1:${srv.address().port}/up`;
  const q = Q.createUploadQueue({ endpoint: ep, retries: 0, concurrency: 1 });
  const fails = []; let done = 0;
  q.on('failed', (e) => fails.push(e.error.code ?? e.error.name)); q.on('done', () => done++);
  let tries = 0;
  for (let d = ka - 15; d <= ka + 15; d += 1) {
    for (let k = 0; k < 3; k++) {
      q.add({ name: 'a', data: bytes(10) }); await q.onIdle();
      await sleep(d);
      q.add({ name: 'b', data: bytes(10) }); await q.onIdle();
      tries++;
    }
  }
  log('P-12 stale', `server keepAliveTimeout=${ka}ms, pairs=${tries}, done=${done}, failed=${fails.length} [${[...new Set(fails)].join()}], server saw ${reqs} requests`);
  // 対照(条件を 1 つだけ変える: retries 1)
  const q2 = Q.createUploadQueue({ endpoint: ep, retries: 1, concurrency: 1 });
  const f2 = []; let d2 = 0;
  q2.on('failed', (e) => f2.push(e.error.code)); q2.on('done', () => d2++);
  for (let d = ka - 15; d <= ka + 15; d += 1) {
    for (let k = 0; k < 3; k++) {
      q2.add({ name: 'a', data: bytes(10) }); await q2.onIdle();
      await sleep(d);
      q2.add({ name: 'b', data: bytes(10) }); await q2.onIdle();
    }
  }
  log('P-12 stale control retries=1', `done=${d2}, failed=${f2.length}`);
  srv.close(); srv.closeAllConnections();
}

if (!only || only === 'early-cancel') {
  let conns = 0, open = 0;
  const srv = http.createServer((req, res) => { req.resume(); req.on('end', () => res.end('ok')); });
  srv.on('connection', (c) => { conns++; open++; c.on('close', () => open--); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const agent = http.globalAgent;
  const busy = () => Object.values(agent.sockets).reduce((a, l) => a + l.length, 0);
  const q = Q.createUploadQueue({ endpoint: `http://127.0.0.1:${srv.address().port}/up`, concurrency: 50 });
  let cancelled = 0;
  q.on('failed', () => cancelled++);
  const ids = [];
  for (let i = 0; i < 50; i++) ids.push(q.add({ name: 'e' + i, data: bytes(1000) }));
  await new Promise((r) => queueMicrotask(r)); await Promise.resolve(); // 送信開始の直後(ソケット割り当て前)
  for (const id of ids) q.cancel(id);
  await sleep(500);
  log('early-cancel', `cancelled=${cancelled} server connections=${conns} open=${open} agent-busy=${busy()}`);
  srv.close(); srv.closeAllConnections();
}
process.exit(0);
