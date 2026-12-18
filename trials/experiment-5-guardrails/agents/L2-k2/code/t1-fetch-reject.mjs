// 「ネットワーク以外の理由」の fetch の reject が 'network' として際限なく再接続されるか
// S-31(id の制御文字)、S-05/F-12(url の資格情報)、S-16(fetch が拒むヘッダー)、F-47(600 以上)
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';

async function idCase(label, id) {
  const srv = await server((req, res, i) => {
    if (i === 0) sse(res, `id: ${id}\ndata: first\n\n`);
    else sse(res, 'data: again\n\n', false);
  });
  const s = createEventStream(srv.url, { retryMs: 50 });
  const log = rec(s);
  await sleep(600);
  const errs = log.filter((e) => e.n === 'error');
  out('S-31', label, 'requests', srv.reqs.length, 'errors', errs.length, 'msgs', log.filter((e) => e.n === 'message').length,
    'last error', errs.at(-1)?.kind, errs.at(-1)?.msg?.slice(0, 90), 'state', s.readyState);
  s.close(); await srv.close();
}
await idCase('id=a\\x01b', 'a\x01b');
await idCase('id=a\\x7fb', 'a\x7fb');
await idCase('id=a\\x1bb', 'a\x1bb');
await idCase('control id=ab', 'ab');

// S-05/F-12: 資格情報入りの url
{
  const srv = await server((req, res) => sse(res, 'data: x\n\n', false));
  const u = srv.url.replace('http://', 'http://user:pass@');
  let created;
  try { created = createEventStream(u, { retryMs: 50 }); } catch (e) { out('S-05', 'create threw', e.name, e.message); }
  if (created) {
    const log = rec(created);
    await sleep(600);
    const errs = log.filter((e) => e.n === 'error');
    out('S-05', 'requests at server', srv.reqs.length, 'errors', errs.length, errs[0]?.kind, errs[0]?.willRetry, errs[0]?.msg?.slice(0, 100), 'state', created.readyState);
    created.close();
  }
  // 対照: 資格情報なし
  const c = createEventStream(srv.url, { retryMs: 50 });
  const l2 = rec(c); await sleep(200);
  out('S-05', 'control(no cred)', short(l2)); c.close();
  await srv.close();
}

// S-16: fetch が拒むヘッダー
for (const h of [{ connection: 'close' }, { 'transfer-encoding': 'chunked' }, { 'content-length': '5' }, { host: 'example.com' }, { expect: '100-continue' }, { upgrade: 'websocket' }, { 'keep-alive': 'timeout=5' }]) {
  const srv = await server((req, res) => sse(res, 'data: x\n\n', false));
  let s;
  try { s = createEventStream(srv.url, { retryMs: 50, headers: h }); } catch (e) { out('S-16', JSON.stringify(h), 'create threw', e.name); continue; }
  const log = rec(s);
  await sleep(400);
  const errs = log.filter((e) => e.n === 'error');
  out('S-16', JSON.stringify(h), 'requests', srv.reqs.length, 'opens', log.filter((e) => e.n === 'open').length, 'errors', errs.length, errs[0]?.kind, errs[0]?.msg?.slice(0, 80), 'hostRecv', srv.reqs[0]?.headers.host);
  s.close(); await srv.close();
}

// F-47: 600 以上
for (const code of [600, 999]) {
  const srv = await server((req, res) => { res.writeHead(code, { 'content-type': 'text/event-stream' }); res.end(); });
  const s = createEventStream(srv.url, { retryMs: 50 });
  const log = rec(s);
  await sleep(300);
  out('F-47', code, 'requests', srv.reqs.length, short(log).slice(0, 120));
  s.close(); await srv.close();
}
process.exit(0);
