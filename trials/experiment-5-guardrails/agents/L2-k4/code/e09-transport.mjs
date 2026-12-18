// 送信の細部: P-07/P-08/P-09/V-20/V-22(早い応答)、F-52/S-34(0 バイトの送り直し)、W-02/P-01/W-04(接続拒否)、
// F-20(TLS の失敗)、F-41(retries 0)、W-08(遅い相手)、N-01(取消直後の次の開始と古い接続)、N-10(pause 中のタイムアウト)
import net from 'node:net';
import { createUploadQueue, createUploadQueueWith, httpServer, record, race, delay, fastDeps } from './lib.mjs';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); });
const out = (...a) => console.log(...a);
const which = process.argv[2];
const run = (k) => !which || which === k;

if (run('early')) for (const st of [200, 413, 503]) {
  const srv = await httpServer((req, res) => { res.writeHead(st, { connection: 'close' }); res.end(); });
  const q = createUploadQueue({ endpoint: srv.url, retries: 1 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(8 * 1024 * 1024) });
  const r = await race(q.onIdle(), 5000);
  const prog = ev.filter((e) => e[0] === 'progress');
  out(`early ${st}`, r, 'attempts', srv.reqs.length, 'progress n', prog.length, 'last', JSON.stringify(prog.at(-1)), 'terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await srv.close();
}
if (run('zero')) {
  const srv = await httpServer((req, res, i) => { req.resume(); req.on('end', () => { res.writeHead(i < 2 ? 503 : 200); res.end(); }); });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 3 }, fastDeps());
  const ev = record(q);
  q.add({ name: 'z', data: new Uint8Array(0) });
  await q.onIdle();
  out('F-52 zero-byte resend events', JSON.stringify(ev.map((e) => e.filter((_, j) => j !== 1))), 'CL', srv.reqs.map((r) => r.headers['content-length']).join(','));
  await srv.close();
}
if (run('refused')) {
  const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const port = s.address().port; await new Promise((r) => s.close(r));
  for (const retries of [0, 2]) {
    const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}`, retries });
    const ev = record(q); const t0 = Date.now();
    q.add({ name: 'a', data: new Uint8Array(1) });
    await q.onIdle();
    out(`W-02/W-04 refused retries=${retries}`, 'ms', Date.now() - t0, JSON.stringify(ev));
  }
}
if (run('tls')) {
  const srv = await httpServer((req, res) => { res.end(); });
  const q = createUploadQueueWith({ endpoint: srv.url.replace('http:', 'https:'), retries: 2 }, fastDeps());
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  out('F-20 TLS failure attempts', srv.reqs.length, 'tcp conns', srv.maxOpenSockets, JSON.stringify(ev));
  await srv.close();
}
if (run('slow')) {
  // 相手が 150ms ごとに少しずつ読む。無通信タイムアウト 300ms。全体の上限はあるか
  const srv = await httpServer((req, res) => {
    req.pause();
    const iv = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 2); }, 150);
    req.on('end', () => { clearInterval(iv); res.writeHead(200); res.end(); });
    req.on('close', () => clearInterval(iv));
  });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 0 }, fastDeps({ timeoutMs: 300, chunkSize: 16 * 1024 }));
  const ev = record(q); const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(24 * 1024 * 1024) });
  const r = await race(q.onIdle(), 8000);
  out('W-08 slow reader: onIdle', r, 'after', Date.now() - t0, 'ms, progress events', ev.filter((e) => e[0] === 'progress').length, 'terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await srv.close();
}
if (run('cancelnext')) {
  // concurrency 1。A を送信中に取消 → B が始まる時点で A のサーバ側の接続は閉じているか
  const log = [];
  const srv = await httpServer((req, res, i) => { log.push(`req${i} arrive, open=${srv.openSockets}`); req.on('close', () => log.push(`req${i} close`)); req.resume(); });
  const q = createUploadQueue({ endpoint: srv.url, concurrency: 1, retries: 0 });
  const a = q.add({ name: 'a', data: new Uint8Array(10) });
  q.add({ name: 'b', data: new Uint8Array(10) });
  await delay(100);
  q.cancel(a);
  await delay(200);
  out('N-01', log.join(' | '), 'maxOpenSockets', srv.maxOpenSockets);
  await srv.close();
}
if (run('pausetimeout')) {
  const srv = await httpServer((req, res) => { req.resume(); });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 1 }, fastDeps({ timeoutMs: 200, retryDelayMs: () => 20 }));
  const ev = record(q); const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(1) });
  await delay(20); q.pause();
  await delay(500);
  out('N-10 paused during attempt: events', JSON.stringify(ev.map((e) => e.filter((_, j) => j !== 1))), 'attempts', srv.reqs.length, 'onIdle', await race(q.onIdle(), 50));
  q.resume(); await race(q.onIdle(), 1000);
  out('N-10 after resume attempts', srv.reqs.length, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await srv.close();
}
process.exit(0);
