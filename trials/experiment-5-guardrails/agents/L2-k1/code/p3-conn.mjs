// 接続・待ち・本文の扱い。case 名を引数で選ぶ。
import net from 'node:net';
import { server, queue, record, withTimeout, sleep } from './h.mjs';

const big = (n) => new Uint8Array(n).fill(7);
const c = process.argv[2];
const out = {};

if (c === 'endlessBody' || c === 'endlessBodyCtl') {
  // W-11 / W-12 / N-21: 200 の後、本文を流し続ける(対照: 本文を閉じる)
  const srv = await server((req, res) => {
    req.resume();
    req.on('end', () => {
      if (c === 'endlessBodyCtl') return res.end('ok');
      res.writeHead(200);
      const t = setInterval(() => res.write('x'.repeat(100)), 50);
      res.on('close', () => clearInterval(t));
    });
  });
  const q = queue({ endpoint: srv.url, concurrency: 1 }, { idle: 300 });
  const ev = record(q);
  for (const n of ['a', 'b', 'c']) q.add({ name: n, data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.openAtIdle = srv.open;
  await sleep(1500);
  out.openAfter1500ms = srv.open;
  out.maxOpen = srv.maxOpen;
  out.done = ev.filter((e) => e[0] === 'done').length;
  srv.close();
} else if (c === 'retryOverlap' || c === 'retryOverlapCtl') {
  // INV-09: 503 の後、本文を流し続ける。送り直しの間、同じ項目の接続が 2 つ開くか(対照: 503 で本文を閉じる)
  const srv = await server((req, res, i) => {
    req.resume();
    req.on('end', () => {
      if (i >= 1 || c === 'retryOverlapCtl') return res.writeHead(i >= 1 ? 200 : 503).end();
      res.writeHead(503);
      const t = setInterval(() => res.write('x'), 50);
      res.on('close', () => clearInterval(t));
    });
  });
  const q = queue({ endpoint: srv.url, concurrency: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.length;
  out.maxOpen = srv.maxOpen;
  out.firstStillOpenAtIdle = !srv.log[0].closed;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
} else if (c === 'stallBody') {
  // W-10: 200 の後、本文が止まる → idle で接続を切るか
  const srv = await server((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.write('x'); }); });
  const q = queue({ endpoint: srv.url }, { idle: 300 });
  record(q);
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.openAtIdle = srv.open;
  await sleep(800);
  out.openAfter800ms = srv.open;
  srv.close();
} else if (c === 'early200' || c === 'early200ctl') {
  // F-09 / F-10: 本文を読まずに 200 のヘッダーを先に返し、接続は保つ。sent=total の progress は OS に渡した数か
  const size = 32 * 1024 * 1024;
  const srv = await server((req, res) => {
    if (c === 'early200ctl') { req.resume(); req.on('end', () => res.end()); return; }
    req.pause();
    res.writeHead(200);
    res.write('');
    res.flushHeaders();
  });
  const q = queue({ endpoint: srv.url }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(size) });
  out.onIdle = await withTimeout(q.onIdle(), 5000);
  const prog = ev.filter((e) => e[0] === 'progress');
  out.progressCount = prog.length;
  out.lastTwoProgress = prog.slice(-2);
  out.lastRealProgressBeforeTotal = prog.length >= 2 ? prog[prog.length - 2][2] : null;
  out.events = ev.filter((e) => e[0] !== 'progress');
  out.serverReceived = srv.log[0].bytes;
  out.total = size;
  srv.close();
} else if (c === 'noRead') {
  // W-06: 相手が本文を読まない → 時間切れで送り直すか
  const srv = await server((req) => { req.pause(); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(32 * 1024 * 1024) });
  out.onIdle = await withTimeout(q.onIdle(), 5000);
  out.requests = srv.log.length;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
} else if (c === 'noStatus') {
  // W-09: 本文を読み切った後、状態行を返さない
  const srv = await server((req) => { req.resume(); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.length;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
} else if (c === 'refused') {
  // W-02 / P-01 / F-35: 接続拒否
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  s.close();
  const q = queue({ endpoint: `http://127.0.0.1:${port}`, retries: 2 }, { idle: 300 });
  const ev = record(q);
  let tries = 0;
  q.on('progress', (e) => { if (e.sent === 0) tries++; });
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.attempts = tries;
  out.events = ev.filter((e) => e[0] !== 'progress');
} else if (c === 'userinfo') {
  // F-03: endpoint のユーザー情報
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.writeHead(404).end()); });
  const q = queue({ endpoint: srv.url.replace('http://', 'http://user:secret@') + '/up/' }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(0) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.headers = srv.log[0].headers;
  out.url = srv.log[0].url;
  out.events = ev;
  srv.close();
} else if (c === 'headers') {
  // N-18 / S-47 / PQ-22 / S-11 / S-12: 0 バイトの要求のヘッダーと URL
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.end()); });
  const q1 = queue({ endpoint: srv.url + '/up//' });
  const q2 = queue({ endpoint: srv.url });
  const ev = record(q1);
  q1.add({ name: 'd/x y?#%', data: big(0) });
  q2.add({ name: '...', data: big(3) });
  await q1.onIdle();
  await q2.onIdle();
  await sleep(50);
  out.req = srv.log.map((r) => ({ method: r.method, url: r.url, headers: r.headers, bytes: r.bytes }));
  out.events = ev;
  srv.close();
} else if (c === 'cancelOverlap') {
  // N-20 / N-22: 送信中の項目を取り消した直後に同じ name の後ろが始まる。サーバー側で重なるか
  const srv = await server((req, res, i) => { req.pause(); if (i === 1) { req.resume(); req.on('end', () => res.end()); } });
  const q = queue({ endpoint: srv.url, concurrency: 1 }, { idle: 2000 });
  record(q);
  const a = q.add({ name: 'same', data: big(32 * 1024 * 1024) });
  q.add({ name: 'same', data: big(10) });
  await sleep(300);
  q.cancel(a);
  await q.onIdle();
  out.requests = srv.log.map((r) => ({ i: r.i, t: r.t - srv.log[0].t, tClose: r.tClose ? r.tClose - srv.log[0].t : null }));
  out.maxOpen = srv.maxOpen;
  srv.close();
} else if (c === 'addCancel') {
  // W-24: add と同じ同期区間で cancel。サーバーに何か届くか
  let conns = 0;
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.end()); });
  const q = queue({ endpoint: srv.url }, { idle: 300 });
  const ev = record(q);
  const id = q.add({ name: 'a', data: big(10) });
  q.cancel(id);
  await q.onIdle();
  await sleep(300);
  out.requests = srv.log.length;
  out.events = ev;
  srv.close();
} else if (c === 'early200close') {
  // P-09: 本文を読まずに 200 を返して閉じる
  const srv = await server((req, res) => { res.writeHead(200, { connection: 'close' }).end(); req.socket.destroySoon?.(); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(8 * 1024 * 1024) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.length;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
} else if (c === 'redirect' || c === 's503') {
  // N-17 / F-07 / P-17
  const srv = await server((req, res) => { req.resume(); req.on('end', () => (c === 'redirect' ? res.writeHead(307, { location: '/other' }).end() : res.writeHead(503).end())); });
  const q = queue({ endpoint: srv.url }, { idle: 300, delay: () => 10 });
  const ev = record(q);
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.map((r) => r.url);
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
} else if (c === 'malformed') {
  // W-08
  const srv = await server((req) => { req.resume(); req.on('end', () => req.socket.end('HTTP/1.1 2x0 OK\r\n\r\n')); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: big(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.length;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
}
console.log(c, JSON.stringify(out));
process.exit();
