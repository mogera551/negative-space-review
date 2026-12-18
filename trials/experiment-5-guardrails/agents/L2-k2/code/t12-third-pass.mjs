// 三巡目: リダイレクト先が http/https 以外(F-12)、options が配列のとき(S-10)
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';
for (const loc of ['ftp://example.invalid/x', 'data:text/event-stream,data:%20x%0A%0A']) {
  const srv = await server((req, res) => { res.writeHead(302, { location: loc }); res.end(); });
  const s = createEventStream(srv.url, { retryMs: 50 });
  const log = rec(s);
  await sleep(300);
  const errs = log.filter((e) => e.n === 'error');
  out('F-12', 'redirect to', loc.slice(0, 12), 'reqs', srv.reqs.length, 'errors', errs.length, errs[0]?.kind, errs[0]?.willRetry, errs[0]?.msg?.slice(0, 60));
  s.close(); await srv.close();
}
{
  const srv = await server((req, res) => sse(res, '', false));
  const arr = []; arr.retryMs = 'not-a-number';
  let r; try { const s = createEventStream(srv.url, arr); r = 'accepted(retryMs in array checked?)'; s.close(); } catch (e) { r = e.name; }
  const s2 = createEventStream(srv.url, [{ retryMs: 1 }]);
  const log = rec(s2); await sleep(50);
  out('S-10', 'array with retryMs prop →', r, '; array of options [{retryMs:1}] →', short(log), '(silently treated as {})');
  s2.close(); await srv.close();
}
process.exit(0);
