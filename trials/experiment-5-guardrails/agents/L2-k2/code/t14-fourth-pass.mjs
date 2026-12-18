// 四巡目: X-06(Content-Type の trim の範囲)、X-07(壊れた Location)、X-08(retry 0 の最小の待ち)
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';

// X-06: Content-Type の前後の「空白」。JS の trim は U+00A0 も除く。対照は前後に U+0020
for (const ct of ['text/event-stream\u00a0', '\u00a0text/event-stream', ' text/event-stream ', 'text/event-stream\u0085']) {
  const srv = await server((req, res) => { res.setHeader('content-type', ct); res.writeHead(200); res.end('data: x\n\n'); });
  const s = createEventStream(srv.url, { retryMs: 100000 });
  const log = rec(s); await sleep(120);
  out('X-06', JSON.stringify(ct), '→', short(log));
  s.close(); await srv.close();
}
// X-07: 3xx の Location が URL として解釈できない(1 つのサーバーの応答)
for (const loc of ['http://[bad', 'http://exa mple.com/']) {
  const srv = await server((req, res) => { res.writeHead(302, { location: loc }); res.end(); });
  const s = createEventStream(srv.url, { retryMs: 50 });
  const log = rec(s); await sleep(300);
  const errs = log.filter((e) => e.n === 'error');
  out('X-07', JSON.stringify(loc), 'reqs', srv.reqs.length, 'errors', errs.length, errs[0]?.kind, errs[0]?.status ?? '-', errs[0]?.willRetry, (errs[0]?.msg ?? '').slice(0, 70), short(log).slice(0, 60));
  s.close(); await srv.close();
}
// X-08: retry 0 のとき、切断から次の要求までの間隔(SPEC-35「最低の待ち時間は足さない」)
{
  const srv = await server((req, res, i) => (i < 30 ? sse(res, 'retry: 0\ndata: x\n\n') : sse(res, '', false)));
  const s = createEventStream(srv.url, { retryMs: 0 });
  const errAt = []; s.on('error', () => errAt.push(performance.now()));
  await sleep(500);
  const gaps = srv.reqs.slice(1).map((r, i) => r.at - srv.reqs[i].at);
  out('X-08', 'reqs', srv.reqs.length, 'min gap(ms)', Math.min(...gaps), 'median', gaps.sort((a, b) => a - b)[gaps.length >> 1]);
  s.close(); await srv.close();
  // 対照: setTimeout(0) そのものの間隔
  const t = []; let p = performance.now();
  for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 0)); const n = performance.now(); t.push(n - p); p = n; }
  out('X-08', 'plain setTimeout(0) median(ms)', t.sort((a, b) => a - b)[10].toFixed(2));
}
process.exit(0);
