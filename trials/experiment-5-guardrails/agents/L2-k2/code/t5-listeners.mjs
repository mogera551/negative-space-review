// リスナー、close、signal の確かめ
import { getEventListeners } from 'node:events';
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';
const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(e instanceof Error ? `${e.name}:${e.message}` : `value:${String(e)}`));
const takeUncaught = () => uncaught.splice(0).join(' | ');

const srvKeep = await server((req, res) => {
  if (req.url === '/hang') return; // 応答しない
  if (req.url === '/404') { res.writeHead(404); res.end(); return; }
  if (req.url === '/end') { sse(res, 'data: e\n\n'); return; }
  sse(res, 'data: a\n\ndata: b\n\nretry: 7\n\n', false);
});
const U = (p) => srvKeep.origin + p;

// W-04/W-11/W-13/N-08: 各時点の close()
for (const [p, wait] of [['/hang', 50], ['/', 80], ['/end', 80]]) {
  const s = createEventStream(U(p), { retryMs: 1000 });
  const log = rec(s);
  await sleep(wait);
  const before = s.readyState;
  s.close();
  await sleep(100);
  out('W-04/W-11/W-13', p, 'state before close', before, '→', short(log));
}
// W-03/F-35: ヘッダーが来ないとき、signal(AbortSignal.timeout)で抜けられる
{
  const s = createEventStream(U('/hang'), { signal: AbortSignal.timeout(100) });
  const log = rec(s); await sleep(200);
  out('W-03', 'AbortSignal.timeout(100) on hang:', short(log), s.readyState);
}
// F-45/N-13: 受信中の signal の中止は同期に 'close'。close() と中止の重なりで 1 回
{
  const ac = new AbortController();
  const s = createEventStream(U('/'), { signal: ac.signal });
  const log = rec(s); await sleep(80);
  let inAbortSync;
  ac.signal.addEventListener('abort', () => { inAbortSync = log.map((e) => e.n).includes('close'); });
  ac.abort(); s.close(); ac.signal.dispatchEvent(new Event('abort'));
  await sleep(30);
  out('F-45/N-13', 'close fired before later abort listener:', inAbortSync, 'close count', log.filter((e) => e.n === 'close').length);
  out('V-13', 'abort listeners left on signal after abort:', getEventListeners(ac.signal, 'abort').length - 1, '(minus the test listener)');
}
// V-13: close() で signal の見張りを外すか、閉じる失敗でも外すか
{
  const ac = new AbortController();
  const ss = [];
  for (let i = 0; i < 5; i++) ss.push(createEventStream(U('/'), { signal: ac.signal }));
  await sleep(50);
  const during = getEventListeners(ac.signal, 'abort').length;
  ss.forEach((s) => s.close());
  const afterClose = getEventListeners(ac.signal, 'abort').length;
  const f = createEventStream(U('/404'), { signal: ac.signal }); await sleep(60);
  out('V-13', 'listeners while open', during, 'after close()', afterClose, 'after 404-close', getEventListeners(ac.signal, 'abort').length, f.readyState);
}
// N-12/C-05/V-05: リスナーの中の abort() と close()
for (const how of ['close', 'abort']) {
  const ac = new AbortController();
  const s = createEventStream(U('/'), { signal: ac.signal });
  const seen = [];
  s.on('message', (m) => { seen.push('L1:' + m.data); if (how === 'close') s.close(); else ac.abort(); });
  s.on('message', (m) => seen.push('L2:' + m.data));
  s.on('close', () => seen.push('close'));
  await sleep(100);
  out('N-12/C-05', how, seen.join(' '), s.readyState);
}
// N-10/C-21/V-03/N-09: 閉じる失敗の 'error' リスナーの中の close()、例外
{
  const s = createEventStream(U('/404'));
  const seen = [];
  s.on('error', (e) => { seen.push('E1:' + s.readyState); s.close(); throw new Error('E1 threw'); });
  s.on('error', () => seen.push('E2:' + s.readyState));
  s.on('close', () => seen.push('close:' + s.readyState));
  await sleep(60);
  out('N-10/C-21/V-03', seen.join(' '), 'uncaught:', takeUncaught());
}
// C-06/V-02/C-10: 再接続する失敗の 'error' の中の readyState、close()、例外
{
  const s = createEventStream(U('/end'), { retryMs: 30 });
  const seen = [];
  s.on('error', (e) => { seen.push(`E1:${e.willRetry}:${s.readyState}`); throw 'str'; });
  s.on('open', () => seen.push('open:' + s.readyState));
  await sleep(120);
  s.close();
  out('V-02/C-10/V-04', seen.slice(0, 6).join(' '), 'uncaught:', takeUncaught().slice(0, 60));
  const s2 = createEventStream(U('/end'), { retryMs: 30 });
  const seen2 = [];
  s2.on('error', () => { seen2.push('E:' + s2.readyState); s2.close(); });
  s2.on('close', () => seen2.push('close:' + s2.readyState));
  s2.on('open', () => seen2.push('open'));
  await sleep(120);
  out('C-06/V-18', seen2.join(' '));
}
// N-11/C-11/C-08: 'close' リスナーの中の close()、例外、on('close')
{
  const s = createEventStream(U('/'));
  const seen = [];
  s.on('close', () => { seen.push('C1'); s.close(); s.on('close', () => seen.push('late')); throw new Error('C1 threw'); });
  s.on('close', () => seen.push('C2'));
  await sleep(50); s.close(); await sleep(20);
  out('N-11/C-11/C-08', seen.join(' '), 'uncaught:', takeUncaught());
}
// C-18/W-16/N-22: 中止済みの signal。生成直後に登録、後のティックに登録、close リスナーの例外
{
  const s = createEventStream(U('/'), { signal: AbortSignal.abort() });
  const seen = [];
  s.on('close', () => { seen.push('close-sync'); throw new Error('close threw'); });
  s.on('open', () => seen.push('open')); s.on('message', () => seen.push('msg'));
  await Promise.resolve();
  s.on('close', () => seen.push('close-late'));
  await sleep(30);
  out('C-18/W-16/N-22', seen.join(' '), s.readyState, 'uncaught:', takeUncaught());
}
// C-01/C-02/C-09/C-04/W-17/C-22: 同期の例外、Error 以外の値、戻り値
{
  const s = createEventStream(U('/'));
  const seen = [];
  s.on('open', () => { throw new Error('open threw'); });
  s.on('open', () => seen.push('open2'));
  s.on('message', (m) => { seen.push('M1:' + m.data); if (m.data === 'a') throw undefined; return 42; });
  s.on('message', (m) => { seen.push('M2:' + m.data); if (m.data === 'a') throw null; return new Promise(() => {}); });
  s.on('message', (m) => { if (m.data === 'b') return Promise.reject('rej-' + m.data); });
  await sleep(80);
  s.close(); await sleep(10);
  out('C-01/C-02/C-09/C-04/W-17/C-22', seen.join(' '), 'uncaught(order):', takeUncaught());
}
// W-18: 閉じた後に reject するリスナーの Promise
{
  const s = createEventStream(U('/'));
  s.on('message', () => new Promise((_, rej) => setTimeout(() => rej(new Error('late reject')), 50)));
  await sleep(40); s.close(); await sleep(80);
  out('W-18', 'uncaught after closed:', takeUncaught().split(' | ').slice(0, 1).join());
}
// F-22: 凍結したオブジェクトの書き換え / V-15 / F-23
{
  const s = createEventStream(U('/'));
  const objs = []; const errs = [];
  s.on('message', (m) => { objs.push(m); m.data = 'changed'; });
  s.on('message', (m) => objs.push(m));
  await sleep(60); s.close(); await sleep(10);
  out('F-22/V-15', 'same obj to both listeners', objs[0] === objs[1], 'different per message', objs[0] !== objs[2], 'frozen', Object.isFrozen(objs[0]), 'data', objs[0].data, 'uncaught:', takeUncaught().slice(0, 80));
  const s2 = createEventStream(U('/404'));
  const e = []; s2.on('error', (x) => e.push(x)); s2.on('error', (x) => e.push(x));
  await sleep(50);
  out('F-23/F-49/F-24', 'same error instance', e[0] === e[1], 'frozen', Object.isFrozen(e[0]), "'cause' in", 'cause' in e[0], "'status' in", 'status' in e[0], 'name', e[0].name, 'msg', JSON.stringify(e[0].message), 'ctor.length', e[0].constructor.length);
}
// C-14/N-02/C-07/V-10/C-12: 登録の重複、配信中の登録、this
{
  const s = createEventStream(U('/'));
  const seen = []; const f = function () { seen.push('f:' + (this === undefined ? 'this=undefined' : typeof this)); };
  s.on('message', f); s.on('message', f); s.on('open', f);
  let added = false;
  s.on('message', (m) => { if (!added) { added = true; s.on('message', (x) => seen.push('late:' + x.data)); } });
  await sleep(60); s.close();
  out('C-14/N-02/C-07/C-12', seen.join(' '));
}
// F-07: readyState への代入
{
  const s = createEventStream(U('/'));
  let r; try { s.readyState = 'closed'; r = 'no throw, value=' + s.readyState; } catch (e) { r = e.name + ': ' + e.message; }
  out('F-07', r); s.close();
}
// F-05/F-06/V-19
{
  const s = createEventStream(U('/end'), { retryMs: 30 });
  const seen = ['create:' + s.readyState];
  s.on('message', () => seen.push('msg:' + s.readyState));
  s.on('error', () => { setTimeout(() => seen.push('afterTimer:' + s.readyState), 32); });
  await sleep(50); s.close();
  out('F-05/F-06/V-19', seen.slice(0, 4).join(' '));
}
// W-23: open リスナーの中の close()
{
  let resClosed = false;
  const srv = await server((req, res) => { res.on('close', () => { resClosed = true; }); sse(res, 'data: x\n\n', false); });
  const s = createEventStream(srv.url);
  const log = rec(s); s.on('open', () => s.close());
  await sleep(80);
  out('W-23', short(log), 'server saw connection closed', resClosed);
  await srv.close();
}
// C-19: リスナーの中の不正な on()
{
  const s = createEventStream(U('/'));
  s.on('message', () => s.on('bogus', () => {}));
  await sleep(50); s.close(); await sleep(5);
  out('C-19', 'uncaught:', takeUncaught().split(' | ')[0]);
}
await srvKeep.close();
process.exit(0);
