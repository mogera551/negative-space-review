// 5 巡目 d: X-10 サーバーが大きすぎる応答ヘッダー(20KB)を返したとき。対照は 8KB(条件を 1 つだけ変える)
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';
for (const size of [20000, 8000]) {
  const s0 = await server((q, r) => { sse(r, { 'x-big': 'a'.repeat(size) }); r.end('data: x\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 50 }); const log = rec(st);
  await sleep(300); st.close(); s0.close();
  const errs = log.filter((x) => x[0] === 'error');
  show('X-10 header ' + size, { reqs: s0.reqs.length, opens: log.filter((x) => x[0] === 'open').length, nErr: errs.length, first: errs[0]?.[1] && errs[0][1].code + '/' + errs[0][1].cause });
}
process.exit(0);
