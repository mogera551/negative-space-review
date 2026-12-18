// 残りの行(再入、空データの再送、保存済みなのに failed など)
import { Q, createUploadQueueWith, server, sleep, log, record, within, bytes } from './lib.mjs';
const tick = () => new Promise((r) => setImmediate(r));
const T = {};

T.nestedFailed = async () => {
  // C-05 / V-02 / C-15
  const q = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise(() => {}) });
  q.pause();
  const out = [];
  let a, b;
  q.on('failed', (e) => {
    out.push('L1:' + (e.id === a ? 'A' : 'B'));
    if (e.id === a) { out.push('cancelB=' + q.cancel(b)); out.push('cancelA-again=' + q.cancel(a)); q.onIdle().then(() => out.push('inner-onIdle')); }
  });
  q.on('failed', (e) => out.push('L2:' + (e.id === a ? 'A' : 'B')));
  a = q.add({ name: 'a', data: bytes(1) }); b = q.add({ name: 'b', data: bytes(1) });
  q.cancel(a); await tick();
  log('C-05/V-02/C-15', out.join(' '));
};

T.emptyRetry = async () => {
  // F-81 / F-35 / F-32 / N-13
  let n = 0;
  const s = await server((req, res, body) => { n++; res.statusCode = n < 3 ? 500 : 200; res.end(); });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'empty', data: new Uint8Array(0) });
  q.add({ name: 'one', data: bytes(70000) });
  await q.onIdle();
  log('F-81/F-35/N-13', JSON.stringify(ev.map((e) => e.slice(0, 3).concat(e[0] === 'progress' ? [e[3]] : []))));
  await s.close();
};

T.progressAfterCancel = async () => {
  // F-36 / V-09: 送信中に cancel した後に progress が出ないか(相手が遅く読む)
  const s = await server((req, res) => { req.pause(); setTimeout(() => req.resume(), 300); req.on('end', () => res.end('ok')); }, { raw: true });
  const q = Q.createUploadQueue({ endpoint: s.endpoint });
  const ev = [];
  let cancelled = false;
  q.on('progress', (e) => ev.push((cancelled ? 'AFTER:' : '') + e.sent));
  q.on('failed', (e) => ev.push('failed:' + e.error.name));
  const id = q.add({ name: 'p', data: bytes(16 * 1024 * 1024) });
  await sleep(150); cancelled = true; q.cancel(id);
  await sleep(500);
  log('F-36', 'events after cancel', ev.filter((x) => String(x).startsWith('AFTER')).length, 'tail', ev.slice(-2).join());
  await s.close();
};

T.savedButFailed = async () => {
  // P-05 / P-04: サーバーは保存してから応答を返さずに切る
  const saved = [];
  const s = await server((req, res, body) => { saved.push(body.length); req.socket.destroy(); });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 2 }, { retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'x', data: bytes(100) });
  await q.onIdle();
  log('P-05/P-04', 'server saved', saved.length, 'times; result', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
  // P-06: タイムアウト後の再送で、サーバー側に同じ name の要求が並ぶ
  let live = 0, maxLive = 0;
  const s2 = await server((req, res) => { live++; maxLive = Math.max(maxLive, live); setTimeout(() => { live--; }, 1000); }, {});
  const q2 = createUploadQueueWith({ endpoint: s2.endpoint, retries: 1 }, { timeoutMs: 200, retryDelay: () => 5 });
  q2.on('failed', () => {});
  q2.add({ name: 'y', data: bytes(10) });
  await q2.onIdle();
  log('P-06', 'server-side handlers alive at once (server keeps processing after client timeout):', maxLive);
  await s2.close();
};

T.cancelConnections = async () => {
  // W-22: cancel 直後に次を始めたとき、実際の接続数は concurrency を超えるか
  let open = 0, maxOpen = 0;
  const s = await server((req, res) => { req.pause(); }, { raw: true });
  const http = await import('node:http');
  const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
  q.on('failed', () => {});
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push(q.add({ name: 'c' + i, data: bytes(4 * 1024 * 1024) }));
  const busy = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
  for (let i = 0; i < 3; i++) { await sleep(100); q.cancel(ids[i]); await tick(); maxOpen = Math.max(maxOpen, busy()); }
  await sleep(100);
  log('W-22', 'agent busy sockets max right after cancel+next start', maxOpen, 'server open now', s.openSockets());
  q.cancel(ids[3]);
  await s.close();
};

T.viewRange = async () => {
  // N-01: byteOffset を持つビュー
  const s = await server();
  const q = Q.createUploadQueue({ endpoint: s.endpoint });
  const base = bytes(200000);
  q.add({ name: 'v', data: base.subarray(70000, 150000) });
  await q.onIdle();
  const b = s.reqs[0].body;
  log('N-01', 'len', b.length, 'first byte', b[0], 'expected', base[70000]);
  await s.close();
};

const only = process.argv[2];
for (const [k, f] of Object.entries(T)) {
  if (only && !only.split(',').includes(k)) continue;
  try { await f(); } catch (e) { log(k, 'THREW', e?.stack ?? e); }
}
process.exit(0);
