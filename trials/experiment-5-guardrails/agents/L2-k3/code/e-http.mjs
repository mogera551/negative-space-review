// 実サーバーでの縁の場合(待ちの出口、早い応答、切断など)
import { Q, createUploadQueueWith, server, tcp, sleep, log, record, within, bytes } from './lib.mjs';
const only = process.argv[2];
const T = {};

// P-09 / F-31 / X: 本文を受け取る前に 200 を返して終える
T.early2xx = async () => {
  const s = await server((req, res) => { res.end('ok'); }, { raw: true });
  const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
  const ev = record(q);
  q.add({ name: 'big.bin', data: bytes(8 * 1024 * 1024) });
  const r = await within(q.onIdle(), 5000);
  const prog = ev.filter((e) => e[0] === 'progress');
  log('P-09', 'onIdle', r, 'events', ev.length, 'last progress', JSON.stringify(prog.at(-1)), 'last', JSON.stringify(ev.at(-1)));
  await sleep(300);
  log('X-01', 'server open sockets after done', s.openSockets());
  await s.close();
};

// P-09 control: サーバーが本文を読み切ってから 200
T.early2xxControl = async () => {
  const s = await server();
  const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
  const ev = record(q);
  q.add({ name: 'big.bin', data: bytes(8 * 1024 * 1024) });
  const r = await within(q.onIdle(), 5000);
  const prog = ev.filter((e) => e[0] === 'progress');
  log('P-09c', 'onIdle', r, 'last progress', JSON.stringify(prog.at(-1)), 'last', JSON.stringify(ev.at(-1)), 'body', s.reqs[0]?.body.length);
  await sleep(300);
  log('X-01c', 'server open sockets after done', s.openSockets());
  await s.close();
};

// X-01b: 早い 4xx(本文を読まずに 403)で、接続がどれだけ残るか(timeoutMs を 1500 に縮める)
T.early4xxSockets = async () => {
  const s = await server((req, res) => { res.statusCode = 403; res.end('no'); }, { raw: true });
  const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1, retries: 0 }, { timeoutMs: 1500 });
  const ev = record(q);
  for (let i = 0; i < 5; i++) q.add({ name: 'f' + i, data: bytes(4 * 1024 * 1024) });
  const t0 = Date.now();
  await q.onIdle();
  log('X-02', 'all failed in', Date.now() - t0, 'ms; failed:', ev.filter((e) => e[0] === 'failed').map((e) => e[3]).join(','), 'server open sockets now', s.openSockets(), 'connections', s.connections());
  await sleep(2000);
  log('X-02', 'after 2s open sockets', s.openSockets());
  await s.close();
};

// P-08: 本文の途中で 413 を返して接続を切る
T.early413close = async () => {
  const out = [];
  for (let i = 0; i < 6; i++) {
    const s = await server((req, res) => { res.statusCode = 413; res.setHeader('connection', 'close'); res.end('too big', () => req.socket.destroy()); }, { raw: true });
    const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1, retries: 2 }, { retryDelay: () => 10 });
    const ev = record(q);
    q.add({ name: 'f', data: bytes(16 * 1024 * 1024) });
    await within(q.onIdle(), 5000);
    out.push(`${s.reqs.length}req:${ev.filter((e) => e[0] === 'failed').map((e) => e[2] + '/' + e[3]).join()}`);
    await s.close();
  }
  log('P-08', out.join(' | '));
};

// F-40: 2xx のヘッダーの後、本文の途中で切れる
T.cut2xxBody = async () => {
  let n = 0;
  const s = await server((req, res) => {
    n++;
    if (n === 1) { res.writeHead(200, { 'content-length': '100' }); res.write('x'.repeat(10)); setTimeout(() => req.socket.destroy(), 50); }
    else res.end('ok');
  });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 10, timeoutMs: 3000 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 2000);
  log('F-40', 'onIdle', r, 'reqs', s.reqs.length, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
};

// W-11 / W-13 / P-16: 2xx の後、応答本文が少しずつ流れ続ける(timeoutMs 300 に縮め、100ms ごとに 1 バイト)
T.trickleBody = async () => {
  const s = await server((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    const t = setInterval(() => res.write('.'), 100);
    res.on('close', () => clearInterval(t));
  });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { timeoutMs: 300 });
  const ev = record(q);
  const id = q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('W-13', 'timeoutMs=300 trickle 100ms: onIdle after 3s =', r, 'events', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  q.cancel(id);
  log('W-13', 'after cancel onIdle =', await within(q.onIdle(), 500));
  await s.close();
};
// 対照: 流れを止めれば timeout になる
T.trickleBodyControl = async () => {
  const s = await server((req, res) => { res.writeHead(200); res.write('.'); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 0 }, { timeoutMs: 300 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('W-12', 'body stops: onIdle', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
};

// W-11: 応答前、要求本文の読み込みが遅い(サーバーが少しずつ読む)
T.slowRead = async () => {
  const s = await server((req, res) => {
    req.pause();
    const t = setInterval(() => { req.read(1024); }, 100);
    req.on('end', () => { clearInterval(t); res.end('ok'); });
  }, { raw: true });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { timeoutMs: 300 });
  const ev = record(q);
  const id = q.add({ name: 'f', data: bytes(64 * 1024 * 1024) });
  const r = await within(q.onIdle(), 3000);
  log('W-11', 'slow reader 1KiB/100ms, timeoutMs=300: onIdle after 3s =', r, 'failed?', ev.some((e) => e[0] === 'failed'));
  q.cancel(id);
  await s.close();
};

// W-07: 相手が読まず drain が来ない
T.noDrain = async () => {
  const s = await server((req, res) => { req.pause(); }, { raw: true });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 0 }, { timeoutMs: 500 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(64 * 1024 * 1024) });
  const t0 = Date.now();
  const r = await within(q.onIdle(), 4000);
  log('W-07', 'no drain: onIdle', r, 'in', Date.now() - t0, 'ms', JSON.stringify(ev.filter((e) => e[0] === 'failed')), 'max sent', Math.max(...ev.filter((e) => e[0] === 'progress').map((e) => e[2])));
  await s.close();
};

// W-10: 応答が来ない
T.noResponse = async () => {
  const s = await server(() => {});
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { timeoutMs: 200, retryDelay: () => 10 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('W-10/F-64', 'onIdle', r, 'reqs', s.reqs.length, JSON.stringify(ev.filter((e) => e[0] === 'failed')));
  await s.close();
};

// W-04: TLS ハンドシェイクが終わらない(何も返さない TCP)
T.tlsHang = async () => {
  const t = await tcp(() => {});
  const q = createUploadQueueWith({ endpoint: `https://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 300 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('W-04', 'tls hang: onIdle', r, JSON.stringify(ev.filter((e) => e[0] === 'failed')));
  await t.close();
};

// X-03: 101 Switching Protocols を返す
T.upgrade101 = async () => {
  const t = await tcp((c) => { c.once('data', () => c.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: foo\r\nConnection: Upgrade\r\n\r\n')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 300 });
  const ev = record(q);
  const id = q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('X-03', '101: onIdle after 3s =', r, JSON.stringify(ev));
  q.cancel(id);
  await t.close();
};
// 対照: 同じ生 TCP で 500 を返す
T.upgrade101Control = async () => {
  const t = await tcp((c) => { c.once('data', () => c.end('HTTP/1.1 500 X\r\nContent-Length: 0\r\n\r\n')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 0 }, { timeoutMs: 300 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('X-03c', '500 raw: onIdle =', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};

// F-44: 壊れた応答
T.malformed = async () => {
  const t = await tcp((c) => { c.once('data', () => c.end('GARBAGE\r\n\r\n')); });
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${t.port}/up`, retries: 1 }, { timeoutMs: 1000, retryDelay: () => 10 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  const r = await within(q.onIdle(), 3000);
  log('F-44', 'malformed: onIdle', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await t.close();
};

// F-43: 103 Early Hints の後に 200
T.info103 = async () => {
  const s = await server((req, res) => { res.writeEarlyHints({ link: '</a>; rel=preload' }); setTimeout(() => res.end('ok'), 20); });
  const q = Q.createUploadQueue({ endpoint: s.endpoint });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  log('F-43', '103 then 200: onIdle', await within(q.onIdle(), 2000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
};

// 状態コードいろいろ(W-09, F-37, F-41, F-51, N-09, S-46, S-47, P-11, F-86, P-13)
T.statuses = async () => {
  const codes = [204, 206, 299, 301, 303, 304, 307, 308, 400, 401, 404, 408, 413, 425, 429, 500, 501, 502, 504, 505, 600, 999];
  const res = [];
  for (const code of codes) {
    const s = await server((req, res) => { if (code === 429) res.setHeader('retry-after', '10'); res.statusCode = code; res.end(); });
    const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 2 }, { retryDelay: () => 5 });
    const ev = record(q);
    q.add({ name: 'f', data: bytes(10) });
    const r = await within(q.onIdle(), 3000);
    const last = ev.filter((e) => e[0] !== 'progress').at(-1);
    res.push(`${code}:${s.reqs.length}req→${last?.[0]}${last?.[3] ? '/' + last[3] : ''}${r === 'pending' ? '(PENDING)' : ''}`);
    await s.close();
  }
  log('STATUS', res.join(' '));
};

// F-41: 408 の次に 404
T.s408then404 = async () => {
  let n = 0;
  const s = await server((req, res) => { res.statusCode = ++n === 1 ? 408 : 404; res.end(); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 5 }, { retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  await q.onIdle();
  log('F-41', 'reqs', s.reqs.length, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
};

// W-01 / P-01 / F-84: つながらない(127.0.0.1 と localhost)
T.refused = async () => {
  for (const host of ['127.0.0.1', 'localhost']) {
    const s = await server(); const port = s.port; await s.close();
    const q = createUploadQueueWith({ endpoint: `http://${host}:${port}/up`, retries: 2 }, { retryDelay: () => 5 });
    let starts = 0; let err;
    q.on('progress', (e) => { if (e.sent === 0) starts++; });
    q.on('failed', (e) => { err = e.error; });
    q.add({ name: 'f', data: bytes(10) });
    await within(q.onIdle(), 5000);
    log('W-01/F-84', host, 'attempts', starts, 'error', err?.constructor?.name, 'code', err?.code, 'msg', String(err?.message).slice(0, 60));
  }
};

// P-02 / W-06: 本文の途中で切れたら最初から送り直す
T.cutMidBody = async () => {
  let n = 0; const got = [];
  const s = await server((req, res) => {
    n++;
    let len = 0;
    req.on('data', (c) => { len += c.length; if (n === 1 && len > 200000) { req.socket.destroy(); } });
    req.on('end', () => { got.push(len); res.end('ok'); });
  }, { raw: true });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(1024 * 1024) });
  await within(q.onIdle(), 5000);
  const zeros = ev.filter((e) => e[0] === 'progress' && e[2] === 0).length;
  log('P-02/W-06', 'requests', n, 'completed body len', got.join(), 'sent:0 count', zeros, 'last', JSON.stringify(ev.at(-1)));
  await s.close();
};

// W-05 / S-53 / F-33 / F-34 / F-82 / S-26: progress の刻み
T.progressSteps = async () => {
  const s = await server();
  const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
  const ev = record(q);
  const sizes = { a: 0, b: 1, c: 65536, d: 131072, e: 100000 };
  const ids = {};
  for (const [k, n] of Object.entries(sizes)) ids[q.add({ name: k, data: bytes(n) }).slice(0, 4)] = k;
  await q.onIdle();
  const by = {};
  for (const e of ev) if (e[0] === 'progress') (by[ids[e[1]]] ??= []).push(e[2]);
  log('PROGRESS', JSON.stringify(by), 'content-length', s.reqs.map((r) => r.headers['content-length']).join());
  await s.close();
};

// F-56 / F-57 / F-53 / ヘッダー: 接続の再利用、Expect、user:pass
T.headers = async () => {
  const s = await server();
  const ep = s.endpoint.replace('http://', 'http://user:pa%20ss@');
  const q = Q.createUploadQueue({ endpoint: ep, concurrency: 1 });
  for (let i = 0; i < 3; i++) q.add({ name: 'h' + i, data: bytes(10) });
  await q.onIdle();
  const h = s.reqs[0].headers;
  log('HEADERS', JSON.stringify(h), 'connections for 3 files', s.connections());
  await s.close();
};

// F-73: 終わった後、プロセスが終わるのを妨げるか(子プロセスで確かめる)
T.exitAfterIdle = async () => {
  const { spawnSync } = await import('node:child_process');
  const code = `import {server} from './lib.mjs'; import {createUploadQueue} from '../target/dist/index.js';
    const s = await server(); const q = createUploadQueue({endpoint: s.endpoint}); q.add({name:'f', data:new Uint8Array(5)}); await q.onIdle();
    s.close(); globalThis.t0 = Date.now(); process.on('exit', () => console.log('exit after idle ms', Date.now() - globalThis.t0));`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: import.meta.dirname, encoding: 'utf8', timeout: 20000 });
  log('F-73', r.stdout.trim(), r.stderr.trim().slice(0, 200), 'total', Date.now() - t0);
};

// S-08: IPv6
T.ipv6 = async () => {
  const http = await import('node:http');
  const s = http.createServer((req, res) => { req.resume(); req.on('end', () => res.end('ok')); });
  try { await new Promise((r, j) => { s.once('error', j); s.listen(0, '::1', r); }); } catch (e) { log('S-08', 'cannot listen ::1', e.code); return; }
  const q = Q.createUploadQueue({ endpoint: `http://[::1]:${s.address().port}/up` });
  const ev = record(q);
  q.add({ name: 'f', data: bytes(10) });
  log('S-08', 'ipv6 onIdle', await within(q.onIdle(), 3000), JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  s.close();
};

for (const [k, f] of Object.entries(T)) {
  if (only && !only.split(',').includes(k)) continue;
  try { await f(); } catch (e) { log(k, 'THREW', e); }
}
process.exit(0);
