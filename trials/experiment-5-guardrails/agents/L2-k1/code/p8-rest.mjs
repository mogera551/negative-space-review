// 未決の候補の残り。
import { server, queue, record, withTimeout, sleep, createQueueWith, defaultInternals } from './h.mjs';
const c = process.argv[2];
const out = {};
if (c === 'P-05/06/07') {
  // サーバーは本文を受け取り保存したが、応答を返さずに切る(応答だけ失われる)。毎回
  const stored = [];
  const srv = await server((req, res, i) => { const ch = []; req.on('data', (d) => ch.push(d)); req.on('end', () => { stored.push(Buffer.concat(ch).length); req.socket.destroy(); }); });
  const q = queue({ endpoint: srv.url, retries: 2 }, { idle: 300, delay: () => 20 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.storedOnServer = stored;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
}
if (c === 'P-08') {
  // サーバーが保存を終えた後、応答の前に cancel
  const stored = [];
  const srv = await server((req, res) => { req.resume(); req.on('end', () => { stored.push('a'); setTimeout(() => res.end(), 200); }); });
  const q = queue({ endpoint: srv.url }, { idle: 1000 });
  const ev = record(q);
  const id = q.add({ name: 'a', data: new Uint8Array(10) });
  await sleep(100);
  q.cancel(id);
  await q.onIdle();
  await sleep(200);
  out.storedOnServer = stored;
  out.events = ev;
  srv.close();
}
if (c === 'P-03') {
  // 本文の受信中に切れる: サーバーに途中まで届いた後、送り直しは全体を送るか
  const got = [];
  const srv = await server((req, res, i) => { let n = 0; req.on('data', (d) => { n += d.length; if (i === 0 && n >= 100000) { got.push(n); req.socket.destroy(); } }); req.on('end', () => { got.push(n); res.end(); }); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 1000, delay: () => 20 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1024 * 1024) });
  out.onIdle = await withTimeout(q.onIdle(), 5000);
  out.bytesPerRequestOnServer = got;
  out.events = ev.filter((e) => e[0] !== 'progress');
  srv.close();
}
if (c === 'F-15') {
  // 端数を送り出した後に失敗: sent = total の progress は出るか(状態行が来ず時間切れ)
  const srv = await server((req) => { req.resume(); });
  const q = queue({ endpoint: srv.url, retries: 0 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(64 * 1024 + 5) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.events = ev;
  srv.close();
}
if (c === 'F-22') {
  // 一時停止中で、送信中も待ちもなく、再送待ちだけがある状態
  const timers = [];
  let resolvers = [];
  const q = createQueueWith({ endpoint: 'http://h', retries: 1 }, { ...defaultInternals(), transport: () => new Promise((r) => resolvers.push(r)), timers: { setTimeout: (cb) => (timers.push(cb), timers.length), clearTimeout: () => {} } });
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.pause();
  resolvers[0]({ status: 503, statusText: '' });
  await sleep(10);
  out.state = { sending: 0, waiting: 0, retryWait: timers.length, paused: true };
  out.onIdle = await withTimeout(q.onIdle(), 200);
  timers[0]();
  out.afterExpiryAttempts = resolvers.length;
  q.resume();
  out.afterResumeAttempts = resolvers.length;
}
console.log(c, JSON.stringify(out));
process.exit();
