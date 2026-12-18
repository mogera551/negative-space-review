// retry の大きな値: B-064 B-065 B-092(Z)。比較のため X、Y も / 空行のないブロックの retry: B-011 B-038(Y) B-055(Z)
import { load, startServer, sse, sleep } from './common.mjs';

async function run(name, label, body, retryMs = 100, wait = 400) {
  const mod = await load(name);
  const srv = await startServer((req, res, n) => {
    sse(res);
    res.end(n === 0 ? body : '');
  });
  let s;
  try {
    s = mod.createEventStream(srv.url, { retryMs });
  } catch (e) {
    console.log(`${name} [${label}] create threw ${e.constructor.name}: ${e.message}`);
    await srv.close();
    return;
  }
  await sleep(wait);
  s.close();
  await srv.close();
  const gaps = srv.reqs.slice(1).map((r, i) => r.t - srv.reqs[i].t);
  console.log(`${name} [${label}] reqs=${srv.reqs.length} gaps=${gaps.slice(0, 6).join(',')}`);
}
process.on('warning', (w) => console.log('  warning:', w.name));
for (const n of ['X', 'Y', 'Z']) {
  await run(n, 'retry: 3000000000', 'retry: 3000000000\n\n');
  await run(n, 'retry: 20 digits (start retryMs 100)', 'retry: 99999999999999999999\n\n');
  await run(n, 'retryMs 2**31', '', 2 ** 31);
  await run(n, 'unterminated retry: 300 (start 50)', 'retry: 300\n', 50, 800);
}
