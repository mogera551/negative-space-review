// 3 巡目: 読んだだけだった待ちの行と、新しい観点。
// W-23 / C-21 / S-33 / V-12 / zero-early / ipv6 / agent / stale
import http from 'node:http';
import { createUploadQueue, createUploadQueueWith, httpServer, record, race, delay, fastDeps } from './lib.mjs';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e?.name, e?.message); });
const out = (...a) => console.log(...a);
const which = process.argv[2];
const t = (k) => !which || which === k;

if (t('W-23')) {
  // 前の同名が再送保留のまま resume されないとき、後の同名は始まらないか。resume すれば両方終わるか
  const srv = await httpServer((req, res, i) => { req.resume(); req.on('end', () => { res.writeHead(i === 0 ? 500 : 200); res.end(); }); });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 1 }, fastDeps({ retryDelayMs: () => 50 }));
  const ev = record(q);
  q.add({ name: 'same', data: new Uint8Array(1) });
  q.add({ name: 'same', data: new Uint8Array(2) });
  await delay(20); q.pause();
  await delay(300);
  out('W-23 paused: requests', srv.reqs.length, 'onIdle', await race(q.onIdle(), 50));
  q.resume();
  out('W-23 after resume: onIdle', await race(q.onIdle(), 1000), 'requests', srv.reqs.length, 'bodies', srv.reqs.map((r) => r.body).join(','), JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => e[0])));
  await srv.close();
}
if (t('C-21')) {
  // pause 中に failed のリスナーで resume → resume の中では始めず、次のマイクロタスク以降
  const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(404); res.end(); }); });
  const q = createUploadQueue({ endpoint: srv.url, concurrency: 1 });
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'b', data: new Uint8Array(1) });
  let inside = null;
  q.on('failed', () => { if (inside === null) { q.pause(); const before = srv.reqs.length; q.resume(); inside = 'reqs-in-resume-sync:' + (srv.reqs.length - before); } });
  await q.onIdle();
  out('C-21', inside, 'total requests', srv.reqs.length);
  await srv.close();
}
if (t('S-33')) {
  const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
  const q = createUploadQueue({ endpoint: srv.url });
  const ev = record(q);
  const d = new Uint8Array(4); d.buffer.transfer();
  let threw = null; try { q.add({ name: 'a', data: d }); } catch (e) { threw = e.name; }
  await q.onIdle();
  out('S-33 add threw', threw, 'events', JSON.stringify(ev.map((e) => [e[0], e[2]])), 'requests', srv.reqs.length);
  await srv.close();
}
if (t('V-12')) {
  // 最後の試行がタイムアウトする直前・直後に cancel
  for (const at of [250, 350]) {
    const srv = await httpServer((req, res) => { req.resume(); });
    const q = createUploadQueueWith({ endpoint: srv.url, retries: 0 }, fastDeps({ timeoutMs: 300 }));
    const ev = record(q);
    const id = q.add({ name: 'a', data: new Uint8Array(1) });
    await delay(at); q.cancel(id);
    await q.onIdle();
    out(`V-12 cancel at ${at}ms (timeout 300)`, JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2]])));
    await srv.close();
  }
}
if (t('zero-early')) {
  // 0 バイトのファイルで、相手が要求を受けた瞬間に応答する。{0,0} は 1 回出るか(SPEC-35)
  let miss = 0, n = 0;
  const srv = await httpServer((req, res) => { res.writeHead(200); res.end(); req.resume(); });
  for (let i = 0; i < 200; i++) {
    const q = createUploadQueue({ endpoint: srv.url });
    const ev = record(q);
    q.add({ name: 'z' + i, data: new Uint8Array(0) });
    await q.onIdle();
    n++; if (ev.filter((e) => e[0] === 'progress').length !== 1) miss++;
  }
  out('zero-early: runs', n, 'runs without exactly one {0,0}', miss);
  await srv.close();
}
if (t('ipv6')) {
  const server = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
  try {
    await new Promise((r, j) => { server.once('error', j); server.listen(0, '::1', r); });
    const q = createUploadQueue({ endpoint: `http://[::1]:${server.address().port}/up/` });
    const ev = record(q);
    q.add({ name: 'a', data: new Uint8Array(1) });
    await q.onIdle();
    out('ipv6', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[3]])));
  } catch (e) { out('ipv6 listen failed', e.code); }
  server.close();
}
if (t('agent')) {
  // N-04: 他のコードがグローバル Agent の maxSockets を 1 にしたとき。concurrency 2、相手は 600ms 後に応答、無通信 300ms
  http.globalAgent.maxSockets = 1;
  const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => setTimeout(() => { res.writeHead(200); res.end(); }, 600)); });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 0, concurrency: 2 }, fastDeps({ timeoutMs: 300 }));
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'b', data: new Uint8Array(1) });
  await q.onIdle();
  out('agent maxSockets=1:', JSON.stringify(ev.map((e) => [e[0], e[2]])), 'server requests', srv.reqs.length);
  http.globalAgent.maxSockets = Infinity;
  await srv.close();
}
if (t('agent-control')) {
  const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => setTimeout(() => { res.writeHead(200); res.end(); }, 200)); });
  http.globalAgent.maxSockets = 1;
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 0, concurrency: 2 }, fastDeps({ timeoutMs: 300 }));
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'b', data: new Uint8Array(1) });
  await q.onIdle();
  out('agent-control (応答 200ms):', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2]])), 'server requests', srv.reqs.length);
  http.globalAgent.maxSockets = Infinity;
  await srv.close();
}
if (t('stale')) {
  // P-18: サーバの keepAliveTimeout ちょうど付近で次を送る。retries 0 で失敗が出るか
  const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
  srv.server.keepAliveTimeout = 100;
  let fails = 0, runs = 0;
  const q = createUploadQueue({ endpoint: srv.url, retries: 0, concurrency: 1 });
  q.on('failed', (e) => { fails++; if (fails <= 2) out('stale fail', e.error.code, e.error.message); });
  for (let i = 0; i < 60; i++) {
    q.add({ name: 'k' + i, data: new Uint8Array(1) });
    await q.onIdle();
    runs++;
    await delay(95 + (i % 10));
  }
  out('stale: runs', runs, 'fails', fails);
  await srv.close();
}
process.exit(0);
