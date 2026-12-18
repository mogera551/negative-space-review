// 追加の確かめ: C-02 / F-28 / P-03 / P-07 / V-01
import { Q, createUploadQueueWith, server, sleep, log, record, within, bytes } from './lib.mjs';
const tick = () => new Promise((r) => setImmediate(r));
const errs = [];
process.on('uncaughtException', (e) => errs.push(e.message));

// C-02: cancel の中の failed リスナーが投げる
{
  const q = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise(() => {}) });
  q.pause();
  q.on('failed', () => { throw new Error('in-cancel'); });
  const id = q.add({ name: 'a', data: bytes(1) });
  let r; let leaked = 'no';
  try { r = q.cancel(id); } catch { leaked = 'yes'; }
  await tick();
  log('C-02', 'cancel returned', r, 'leaked from cancel', leaked, 'uncaught', errs.join());
}
// F-28: failed リスナーなしで失敗
{
  errs.length = 0;
  const s = await server((req, res) => { res.statusCode = 404; res.end(); });
  const q = Q.createUploadQueue({ endpoint: s.endpoint });
  q.add({ name: 'a', data: bytes(1) });
  await q.onIdle(); await tick();
  log('F-28', 'no failed listener: uncaught', errs.length, 'onIdle resolved');
  await s.close();
}
// P-03: 本文の途中で毎回切れて送り直しを使い切る(サーバーに途中までが残る)
{
  const partial = [];
  const s = await server((req, res) => { let n = 0; req.on('data', (c) => { n += c.length; if (n > 100000) { partial.push(n); req.socket.destroy(); } }); }, { raw: true });
  const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 2 }, { retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'p', data: bytes(1024 * 1024) });
  await q.onIdle();
  log('P-03', 'server got partial bodies', partial.join(), 'result', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
}
// P-07: サーバーが本文を受け取り保存した後(応答前)に cancel
{
  const saved = [];
  const s = await server((req, res, body) => { saved.push(body.length); setTimeout(() => res.end('ok'), 300); });
  const q = Q.createUploadQueue({ endpoint: s.endpoint });
  const ev = record(q);
  const id = q.add({ name: 'c', data: bytes(1000) });
  await sleep(100);
  log('P-07', 'server saved', saved.join(), 'cancel', q.cancel(id));
  await sleep(400);
  log('P-07', 'events', JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await s.close();
}
// V-01: 2xx を受け取った後、then の前に cancel(偽 transport の解決直後に同期で cancel)
{
  let res;
  const q = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => new Promise((r) => { res = r; }) });
  const ev = record(q);
  const id = q.add({ name: 'v', data: bytes(1) });
  await tick();
  res(); const r = q.cancel(id);
  await tick();
  log('V-01', 'resolve then cancel in same tick: cancel', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
}
process.exit(0);
