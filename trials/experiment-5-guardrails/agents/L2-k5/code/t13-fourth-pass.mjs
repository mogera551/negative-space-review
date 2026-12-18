// 四巡目: 残っていた「読んだだけ」の行の抜き取りと、signal を無視する fetch で OPEN 中に close() したとき(X-07)。
import { createEventStream, startServer, sse, sleep, record } from './lib.mjs';

const cnt = {}; const heads = {}; let openConns = 0;
const srv = await startServer((req, res) => {
  const p = req.url; const n = (cnt[p] = (cnt[p] ?? 0) + 1); (heads[p] ??= []).push(req.headers);
  if (p === '/hold') { openConns++; res.on('close', () => openConns--); sse(res); res.write('data: h\n\n'); return; }
  if (p === '/401') { res.writeHead(401); res.end(); return; }
  if (p === '/503ra') { res.writeHead(503, { 'retry-after': '3600' }); res.end(); return; }
  if (p === '/html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<p>'); return; }
  if (p === '/then404') { if (n === 1) { sse(res); res.end('data: a\n\n'); } else { res.writeHead(404); res.end(); } return; }
  if (p === '/retry503') { if (n === 1) { sse(res); res.end('retry: 30\n\n'); } else { res.writeHead(503); res.end(); } return; }
  if (p === '/301') { res.writeHead(301, { location: '/target' }); res.end(); return; }
  if (p === '/target') { sse(res); res.end('data: t\n\n'); return; }
  if (p === '/bom') { sse(res); res.end(n <= 2 ? '\uFEFFdata: x\n\n' : ''); return; }
  if (p === '/carry') { sse(res); res.end(n === 1 ? 'event: e1\ndata: part' : 'data: two\n\n'); return; }
  if (p === '/two') { sse(res); res.write('data: 1\n\ndata: 2\n\n'); return; }
  if (p === '/hugeretry') { sse(res); res.end(n === 1 ? 'retry: 99999999999\n\n' : ''); return; }
  if (p === '/eof') { sse(res); res.end(); return; }
  res.writeHead(404); res.end();
});
const caught = []; process.on('uncaughtException', (e) => caught.push(String(e?.message ?? e)));
const warns = []; process.on('warning', (w) => warns.push(w.name));
const watch = async (path, ms, opts = { retryMs: 20 }) => { const s = createEventStream(`${srv.base}${path}`, opts); const log = record(s); await sleep(ms); s.close(); await sleep(5); return { log, s }; };

// P-13 / F-53 / F-68 / P-18 / V-02 / F-64 / F-24 / F-67
let r = await watch('/401', 80); console.log('P-13 401:', r.log.join(' '), ' 要求=', cnt['/401']);
r = await watch('/html', 80); console.log('F-53 200+text/html:', r.log.join(' '), ' 要求=', cnt['/html']);
r = await watch('/then404', 100); console.log('F-68 open のあと再接続で 404:', r.log.join(' '), ' 要求=', cnt['/then404']);
r = await watch('/503ra', 110); console.log('P-18/F-64 503+Retry-After:3600 を 110ms: 要求=', cnt['/503ra'], ' 最初の error=', r.log[0]);
{ const s = createEventStream(`${srv.base}/retry503`, { retryMs: 5000 }); const t0 = Date.now(); const ts = []; s.on('error', () => ts.push(Date.now() - t0)); await sleep(150); s.close(); console.log('V-02 retry: 30 のあとの 503 の再接続間隔(error 時刻 ms):', ts.join(',')); }
r = await watch('/301', 70); console.log('F-24/F-67 301:', `/301 への要求=${cnt['/301']} /target=${cnt['/target']}`, ' 再接続の accept=', heads['/301'].map((h) => h.accept).join('|'), ' cache-control=', heads['/301'].at(-1)['cache-control']);
// V-22 / V-11
r = await watch('/bom', 70); console.log('V-22 接続ごとの BOM:', r.log.filter((x) => x.startsWith('message')).join(' '));
r = await watch('/carry', 40); console.log('V-11 前の接続の未配信バッファ:', r.log.filter((x) => x.startsWith('message')).slice(0, 2).join(' '));
// N-20 / W-17 / S-36(本体経由): 巨大な retry のあと、すぐ再接続しないか、TimeoutOverflowWarning が出ないか
{ const s = createEventStream(`${srv.base}/hugeretry`, { retryMs: 10 }); await sleep(150); console.log('N-20/S-36 巨大な retry の後 150ms の要求数=', cnt['/hugeretry'], ' readyState=', s.readyState, ' warnings=', JSON.stringify(warns)); s.close(); }
{ const s = createEventStream(`${srv.base}/eof`, { retryMs: 2147483647 }); await new Promise((x) => s.on('error', x)); await sleep(50); const st = s.readyState; s.close(); console.log('W-17 2147483647ms: 待ち中の readyState=', st, ' warnings=', JSON.stringify(warns)); }

// C-01 / C-03 / C-04 / C-13 / C-25 / N-16
{
  caught.length = 0;
  const s = createEventStream(`${srv.base}/two`);
  const seen = [];
  s.on('open', () => { throw new Error('open-throw'); });
  s.on('message', async (m) => { seen.push(`start${m.data}`); await sleep(30); seen.push(`end${m.data}`); });
  s.on('message', (m) => { throw new Error(`msg-throw-${m.data}`); });
  await sleep(100); s.close(); await sleep(5);
  console.log('C-01/C-04/C-13/C-25:', seen.join(' '), ' uncaught=', JSON.stringify(caught));
}
{
  caught.length = 0;
  const s = createEventStream(`${srv.base}/eof`, { retryMs: 20 });
  let opens = 0; s.on('open', () => opens++);
  s.on('error', () => { throw new Error('err-throw'); });
  await sleep(70); s.close(); await sleep(5);
  console.log('C-03 error リスナーが投げても再接続:', `open=${opens} uncaught数=${caught.length}`);
}
{
  caught.length = 0;
  const s = createEventStream(`${srv.base}/two`);
  const order = [];
  s.on('message', () => { order.push('listener'); s.close(); order.push(`closed:${s.readyState}`); throw new Error('before-close'); });
  s.on('close', () => order.push(`close-event uncaught=${caught.length}`));
  await sleep(80);
  console.log('N-16 CLOSED にした同じリスナーの例外:', order.join(' '), ' 最終 uncaught=', JSON.stringify(caught));
}
// C-17 / C-26 / N-10 / C-27
{
  const s = createEventStream(`${srv.base}/two`); const f = []; const fn = (m) => f.push(m ? `msg${m.data}` : 'close');
  s.on('message', fn); s.on('message', fn); s.on('close', fn);
  await sleep(60); s.close(); await sleep(5);
  console.log('C-17/C-26/N-10:', f.join(' '));
}
{
  const s = createEventStream(`${srv.base}/401`); let s2; const seen = [];
  s.on('error', () => { s2 = createEventStream(`${srv.base}/two`, { headers: { authorization: 'new' } }); s.close(); });
  s.on('close', () => seen.push('old close'));
  await sleep(60);
  console.log('C-27 作り直し:', seen.join(' '), ' 新しい方=', s2?.readyState, ' 新しい方の authorization=', heads['/two'].at(-1).authorization); s2?.close();
}
// X-07: signal を無視する fetch(init を組み直すラッパー)で OPEN 中に close()。サーバー側の接続は閉じるか。対照は素の fetch。
for (const wrap of [false, true]) {
  const real = globalThis.fetch;
  if (wrap) globalThis.fetch = (u, init) => real(u, { method: init.method, headers: init.headers, redirect: init.redirect });
  const s = createEventStream(`${srv.base}/hold`, { retryMs: 100000 });
  await new Promise((x) => s.on('message', x));
  const before = openConns; s.close(); await sleep(300);
  console.log(`X-07 ${wrap ? 'signal を渡さないラッパー' : '対照: 素の fetch'}: close 前の接続=${before} close 後 300ms の接続=${openConns} readyState=${s.readyState}`);
  globalThis.fetch = real;
}
// X-07 の C-REQ 版(W-21): 応答前に close()、ラッパー経由
{
  const real = globalThis.fetch;
  globalThis.fetch = (u, init) => real(u, { method: init.method, headers: init.headers });
  const s = createEventStream(`${srv.base}/hold`, { retryMs: 100000 }); const log = record(s);
  s.close(); await sleep(300);
  console.log('W-21 ラッパー経由で応答前に close():', log.join(' '), ' 300ms 後の接続=', openConns);
  globalThis.fetch = real;
}
await srv.close();
process.exit(0);
