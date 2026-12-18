// 二巡目: F-13(TLS の失敗)、W-14(cancel が決着しない)、W-22(前の接続の遅れた決着)
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';
const unhandled = [];
process.on('unhandledRejection', (r) => unhandled.push(String(r?.message ?? r)));

// F-13: http のサーバーに https で接続する(TLS のハンドシェイクが失敗する)
{
  const srv = await server((req, res) => sse(res, 'data: x\n\n', false));
  const s = createEventStream(srv.url.replace('http:', 'https:'), { retryMs: 50 });
  const log = rec(s);
  await sleep(400);
  const errs = log.filter((e) => e.n === 'error');
  out('F-13', 'errors', errs.length, errs[0]?.kind, errs[0]?.willRetry, errs[0]?.msg?.slice(0, 80), 'state', s.readyState);
  s.close(); await srv.close();
}
const realFetch = globalThis.fetch;
// W-14: 受け入れない応答の body.cancel が決着しない。'error' と 'close'、再接続のタイマーは待たされるか
for (const code of [404, 500]) {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { status: code, headers: new Headers(), body: { cancel: () => new Promise(() => {}) } }; };
  const s = createEventStream('http://x.invalid/', { retryMs: 20 });
  const log = rec(s);
  await sleep(90);
  out('W-14', code, 'fetch calls', calls, short(log).slice(0, 100));
  s.close();
}
// W-22: 前の接続の cancel が、次の接続が始まった後に遅れて reject する
{
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    if (n === 1) return { status: 503, headers: new Headers(), body: { cancel: () => new Promise((_, rej) => setTimeout(() => rej(new Error('late cancel reject')), 60)) } };
    return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: second\n\n')); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  const s = createEventStream('http://x.invalid/', { retryMs: 10 });
  const log = rec(s);
  await sleep(120);
  out('W-22', short(log), 'state', s.readyState, 'unhandled', JSON.stringify(unhandled));
  s.close();
}
globalThis.fetch = realFetch;
process.exit(0);
