// id に制御文字(U+0001、U+007F)や、利用者の headers に制御文字・Connection などがあるときの再接続
import { createEventStream, server, rec, delay, sse } from './lib.mjs';

async function caseId(id) {
  const srv = await server((req, res, i) => {
    sse(res);
    if (i === 0) res.end(`id: ${id}\ndata: a\n\n`);
    else res.end('data: later\n\n');
  });
  const s = createEventStream(srv.url, { retryMs: 50 });
  const log = rec(s);
  await delay(600);
  s.close();
  srv.close();
  const errs = log.filter((e) => e[0] === 'error').map((e) => e[1]);
  console.log(JSON.stringify(id), 'requests to server:', srv.requests.length, 'errors:', errs.length,
    'kinds:', [...new Set(errs.map((e) => e.kind + ':' + e.cause))].slice(0, 3));
}

async function caseHeader(headers) {
  const srv = await server((req, res) => { sse(res); res.end('data: x\n\n'); });
  let s;
  try {
    s = createEventStream(srv.url, { retryMs: 50, headers });
  } catch (e) {
    console.log('header', JSON.stringify(headers), 'sync throw:', e.name, e.message);
    srv.close();
    return;
  }
  const log = rec(s);
  await delay(400);
  s.close();
  srv.close();
  const errs = log.filter((e) => e[0] === 'error').map((e) => e[1]);
  console.log('header', JSON.stringify(headers), 'requests:', srv.requests.length, 'errors:', errs.length,
    errs.slice(0, 1).map((e) => `${e.kind} willRetry=${e.willRetry} ${e.cause}`));
}

await caseId('ok-id');
await caseId('a\u0001b');
await caseId('a\u007fb');
await caseId('a\u000bb');
await caseHeader({ 'x-test': 'a\u0001b' });
await caseHeader({ connection: 'close' });
await caseHeader({ 'transfer-encoding': 'chunked' });
await caseHeader({ host: 'example.com' });
await caseHeader({ expect: '100-continue' });
