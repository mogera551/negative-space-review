// 残りの行の確かめ
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';
const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(e instanceof Error ? `${e.name}:${e.message}` : `value:${String(e)}`));

// W-25/W-21: 'error' リスナーが 200ms 同期に止まる。retryMs 100。次の要求はいつか
{
  const srv = await server((req, res, i) => (i === 0 ? sse(res, 'data: a\n\n') : sse(res, '', false)));
  const s = createEventStream(srv.url, { retryMs: 100 });
  let errAt;
  s.on('error', () => { errAt = Date.now(); const t = Date.now(); while (Date.now() - t < 200); });
  await sleep(400);
  out('W-25/W-21', 'next request after error listener began(ms)', srv.reqs[1] ? srv.reqs[1].at - errAt : 'none', '(listener blocked 200ms, retryMs 100)');
  s.close(); await srv.close();
}
// C-03: then が投げる、then が onRejected を 2 回呼ぶ、呼ばない
{
  const srv = await server((req, res) => sse(res, 'data: a\n\n', false));
  const s = createEventStream(srv.url);
  s.on('message', () => ({ then() { throw new Error('then threw'); } }));
  s.on('message', () => ({ then(_, rej) { rej('r1'); rej('r2'); } }));
  s.on('message', () => ({ then() {} }));
  await sleep(60); s.close(); await sleep(5);
  out('C-03', 'uncaught:', uncaught.splice(0).join(' | '));
  await srv.close();
}
// C-20: 利用者が先に付けた中止のリスナーとの順序
{
  const srv = await server((req, res) => sse(res, 'data: a\n\n', false));
  const ac = new AbortController();
  const seen = [];
  ac.signal.addEventListener('abort', () => seen.push('user-before:' + s.readyState));
  const s = createEventStream(srv.url, { signal: ac.signal });
  ac.signal.addEventListener('abort', () => seen.push('user-after:' + s.readyState));
  s.on('close', () => seen.push('close'));
  await sleep(50); ac.abort();
  out('C-20', seen.join(' '));
  await srv.close();
}
// N-26: 利用者の Accept が別の型で、サーバーがその型を返す
{
  const srv = await server((req, res) => { res.writeHead(200, { 'content-type': req.headers.accept }); res.end('{}'); });
  const s = createEventStream(srv.url, { headers: { accept: 'application/json' } });
  const log = rec(s); await sleep(80);
  out('N-26', short(log));
  await srv.close();
}
// V-06: 空白だけの id。メッセージの id はその値、ヘッダーは付けない
{
  const srv = await server((req, res, i) => (i === 0 ? sse(res, 'id: \t \ndata: a\n\n') : sse(res, '', false)));
  const s = createEventStream(srv.url, { retryMs: 30 });
  const log = rec(s); await sleep(100);
  out('V-06', short(log), 'LEI sent on reconnect:', JSON.stringify(srv.reqs[1]?.headers['last-event-id']));
  s.close(); await srv.close();
}
// V-09/V-16: retry: 0 を受けた後、以後ずっと 0 か(3 回目の接続まで)
{
  const srv = await server((req, res, i) => (i === 0 ? sse(res, 'retry: 0\ndata: a\n\n') : i < 3 ? sse(res, 'data: b\n\n') : sse(res, '', false)));
  const s = createEventStream(srv.url, { retryMs: 3000 });
  await sleep(150);
  out('V-09/V-16', 'reqs', srv.reqs.length, 'gaps', srv.reqs.slice(1).map((r, i) => r.at - srv.reqs[i].at).join(','));
  s.close(); await srv.close();
}
// N-18/F-11 系: 再接続の後の同じ id を両方配信 / S-37: 各接続の BOM
{
  const srv = await server((req, res, i) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (i < 2) res.end(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('id: 1\ndata: same\n\n')]));
    else res.flushHeaders();
  });
  const s = createEventStream(srv.url, { retryMs: 20 });
  const log = rec(s); await sleep(120);
  out('N-18/S-37', short(log));
  s.close(); await srv.close();
}
// F-50: fetch が undefined で reject
{
  const real = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(undefined);
  const s = createEventStream('http://x.invalid/', { retryMs: 1000 });
  let e; s.on('error', (x) => { e = x; });
  await sleep(20);
  out('F-50', "'cause' in err =", 'cause' in e, 'cause =', e.cause, 'message', JSON.stringify(e.message));
  s.close(); globalThis.fetch = real;
  const srv = await server((req, res) => sse(res, ''));
  const s2 = createEventStream(srv.url, { retryMs: 1000 });
  let e2; s2.on('error', (x) => { e2 = x; });
  await sleep(50);
  out('F-50', "end error: 'cause' in =", 'cause' in e2, "'status' in =", 'status' in e2);
  s2.close(); await srv.close();
}
// N-20: 'error' リスナーなしの 404 は 'close' だけ
{
  const srv = await server((req, res) => { res.writeHead(404); res.end(); });
  const s = createEventStream(srv.url);
  const seen = []; s.on('close', () => seen.push('close'));
  await sleep(50);
  out('N-20', seen.join(' '), 'uncaught', uncaught.length);
  await srv.close();
}
process.exit(0);
