// 終了まわり: 中止済み signal、各状態での abort、close の回数、'closed' の後の on()
import { createEventStream, server, rec, delay, sse } from './lib.mjs';

// 1. 中止済みの signal
{
  const ac = new AbortController(); ac.abort();
  const s = createEventStream('http://127.0.0.1:1/', { signal: ac.signal });
  const log = rec(s);
  s.close(); // 同期の close()
  console.log('aborted: state', s.readyState, 'log before microtask', JSON.stringify(log));
  await Promise.resolve();
  await delay(10);
  console.log('aborted: log after', JSON.stringify(log));
}

// 2. 各状態での signal の中止
const srvHang = await server((req, res, i) => {
  if (req.url === '/hang') return; // 応答しない
  sse(res);
  if (req.url === '/end') res.end('data: e\n\n');
  else res.write('data: o\n\n');
});
for (const [label, path, wait] of [['connecting', 'hang', 50], ['open', 'open', 100], ['waiting', 'end', 100]]) {
  const ac = new AbortController();
  const s = createEventStream(srvHang.url + path, { signal: ac.signal, retryMs: 10000 });
  const log = rec(s);
  await delay(wait);
  const before = s.readyState;
  ac.abort();
  const after = s.readyState;
  ac.abort();
  s.close();
  await delay(50);
  console.log('abort in', label, 'state before', before, 'after', after, 'log', JSON.stringify(log.map((e) => e[0] + (e[0] === 'error' ? ':' + e[1].kind : ''))));
}

// 3. 'close' の後で on() したリスナー、close() の中で close()
{
  const s = createEventStream(srvHang.url + 'hang');
  const calls = [];
  s.on('close', () => { calls.push('c1'); s.close(); s.on('close', () => calls.push('late-in-close')); });
  s.close();
  s.on('close', () => calls.push('after'));
  s.close();
  await delay(20);
  console.log('close nesting:', calls);
}

// 4. 閉じる失敗の 'error' のリスナーの中で on('close') したもの(Q2-19 で呼ぶ)
{
  const srv = await server((req, res) => { res.writeHead(404); res.end(); });
  const s = createEventStream(srv.url);
  const calls = [];
  s.on('error', () => { calls.push('err:' + s.readyState); s.on('close', () => calls.push('close-added-in-error')); s.on('message', () => calls.push('never')); });
  await delay(100);
  srv.close();
  console.log('close fail:', calls);
}

// 5. リスナーの登録: 同じ関数を 2 回、配信の途中で登録
{
  const srv = await server((req, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\n'); });
  const s = createEventStream(srv.url);
  const calls = [];
  const f = (ev) => calls.push('f' + ev.data);
  s.on('message', f); s.on('message', f);
  s.on('message', (ev) => { if (ev.data === '1') s.on('message', (e2) => calls.push('added' + e2.data)); });
  let first = null;
  s.on('message', (ev) => { if (first === null) first = ev; else calls.push('sameobj?' + (first === ev) + ' frozen=' + Object.isFrozen(ev) + ' hasId=' + ('id' in ev)); });
  await delay(150); s.close(); srv.close();
  console.log('registration:', calls);
}

// 6. リスナーの例外と reject は uncaughtException / 読み取りは続く
{
  const errs = [];
  process.on('uncaughtException', (e) => errs.push(String(e)));
  process.on('unhandledRejection', (e) => errs.push('UR:' + String(e)));
  const srv = await server((req, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\n'); });
  const s = createEventStream(srv.url);
  const got = [];
  s.on('message', (ev) => { throw new Error('sync' + ev.data); });
  s.on('message', async (ev) => { throw new Error('async' + ev.data); });
  s.on('message', (ev) => got.push(ev.data));
  await delay(150); s.close(); srv.close();
  await delay(20);
  console.log('listener errors:', got, errs);
}
srvHang.close();
await delay(20);
process.exit(0);
