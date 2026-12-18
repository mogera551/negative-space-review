// リクエストのヘッダーと url の確かめ
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';

async function hdr(id, opts, bodies, wait = 250, url) {
  const srv = await server((req, res, i) => (i < bodies.length ? sse(res, bodies[i]) : sse(res, '', false)));
  let s;
  try { s = createEventStream(url ? url(srv) : srv.url, { retryMs: 30, ...opts }); } catch (e) { out(id, 'create threw', e.name, e.message); await srv.close(); return; }
  const log = rec(s);
  await sleep(wait);
  out(id, short(log).slice(0, 120), '| per request:', JSON.stringify(srv.reqs.map((r) => ({ url: r.url, accept: r.headers.accept, lei: r.headers['last-event-id'], x: r.headers['x-a'], cc: r.headers['cache-control'] }))));
  s.close(); await srv.close();
  return srv;
}
await hdr('S-30', {}, ['id:  abc \ndata: a\n\n']);
await hdr('V-07', { headers: { 'Last-Event-ID': 'user' } }, ['id\ndata: a\n\n']);
await hdr('V-07 control', { headers: { 'Last-Event-ID': 'user' } }, ['data: a\n\n']);
await hdr('R-02/S-17', { headers: { 'Last-Event-ID': '' } }, ['data: a\n\n']);
await hdr('R-02/S-17 blank', { headers: { 'Last-Event-ID': '  ' } }, ['data: a\n\n']);
await hdr('N-05', { headers: { accept: '' } }, []);
await hdr('S-15', { headers: { aCCept: 'application/json' } }, []);
await hdr('N-04', { headers: { 'cache-control': 'no-cache' } }, []);
await hdr('S-14', { headers: [['x-a', '1'], ['x-a', '2']] }, []);
await hdr('S-47 latin1', { headers: { 'x-a': 'é' } }, []);
await hdr('S-47 japanese', { headers: { 'x-a': '日本' } }, []);
await hdr('F-33/V-17', {}, ['id: 7\n\ndata: a\n\nid\n\ndata: b\n\n']);
await hdr('F-34', { headers: { 'Last-Event-ID': 'user' } }, ['data: a\n\n']);
await hdr('F-54/F-56', { headers: { 'x-a': 'k' } }, ['id: 1\ndata: a\n\n', 'id: 2\ndata: b\n\n'], 300, (srv) => srv.url + 'path?q=1#frag');
// F-42/F-43: 生成後に元の URL と Headers を書き換える
{
  const srv = await server((req, res, i) => (i === 0 ? sse(res, 'data: a\n\n') : sse(res, '', false)));
  const u = new URL(srv.url + 'orig'); const h = new Headers({ 'x-a': 'orig' }); const rec2 = { 'x-a': 'orig' };
  const s = createEventStream(u, { headers: h, retryMs: 30 });
  u.pathname = '/changed'; u.searchParams.set('z', '1'); h.set('x-a', 'changed');
  await sleep(150);
  out('F-42/F-43', JSON.stringify(srv.reqs.map((r) => [r.url, r.headers['x-a']])));
  s.close(); await srv.close();
}
// F-11: 301 を毎回たどり直す / F-10: 別オリジンへのリダイレクトで Authorization と Last-Event-ID
{
  const b = await server((req, res, i) => (i === 0 ? sse(res, 'id: 9\ndata: b\n\n') : sse(res, '', false)));
  const a = await server((req, res) => { res.writeHead(301, { location: b.url + 'dest' }); res.end(); });
  const s = createEventStream(a.url, { retryMs: 30, headers: { authorization: 'Bearer secret', 'x-a': 'custom' } });
  const log = rec(s);
  await sleep(200);
  out('F-11', 'origin A reqs', a.reqs.length, 'B reqs', b.reqs.length, short(log));
  out('F-10', 'B received:', JSON.stringify(b.reqs.map((r) => ({ auth: r.headers.authorization, x: r.headers['x-a'], lei: r.headers['last-event-id'] }))));
  s.close(); await a.close(); await b.close();
}
process.exit(0);
