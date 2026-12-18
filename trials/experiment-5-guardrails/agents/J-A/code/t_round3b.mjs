// 三巡目の追試(やり直し): 生成の後に globalThis.fetch が消えたとき(B-073)。t_round3.mjs ではポート 9 が fetch の禁止ポートで、結果が混ざったので、使えるポートでやり直す
import { load, startServer, sse, sleep, record } from './common.mjs';
const realFetch = globalThis.fetch;
const srv = await startServer((req, res) => {
  sse(res);
  res.end('data: a\n\n');
});
for (const n of ['X', 'Y', 'Z']) {
  const mod = await load(n);
  const s = mod.createEventStream(srv.url, { retryMs: 100 });
  const log = record(s);
  await sleep(50);
  globalThis.fetch = undefined;
  await sleep(450);
  const rs = s.readyState;
  s.close();
  globalThis.fetch = realFetch;
  const errs = log.filter((l) => l.includes(' error '));
  console.log(`${n} fetch removed after open: rs=${rs} errors=${errs.length} last=${(errs.at(-1) ?? '').slice(0, 200)}`);
}
await srv.close();
