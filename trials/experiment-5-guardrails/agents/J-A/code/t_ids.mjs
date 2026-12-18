// id による再接続の失敗: B-061(X) B-040 B-070(Y) B-087 B-014 B-076a(Z) / 長い id: B-006 B-062(X) B-057(Y)
import { load, startServer, sse, sleep, record } from './common.mjs';

async function run(name, id, label, wait = 700) {
  const mod = await load(name);
  const srv = await startServer((req, res, n) => {
    sse(res);
    res.end(n === 0 ? `id: ${id}\ndata: a\n\n` : 'data: again\n\n');
  });
  const s = mod.createEventStream(srv.url, { retryMs: 100 });
  const log = record(s);
  await sleep(wait);
  const rs = s.readyState;
  s.close();
  await srv.close();
  const errs = log.filter((l) => l.includes(' error '));
  console.log(
    `${name} [${label}] reqs=${srv.reqs.length} rs=${rs} errors=${errs.length} first=${(errs[0] ?? '').slice(0, 260)} last2=${log.slice(-2).join(' | ').slice(0, 200)}`,
  );
  if (srv.reqs[1]) {
    const raw = srv.reqs[1].rawHeaders;
    const i = raw.findIndex((h) => h.toLowerCase() === 'last-event-id');
    console.log(`   2nd req Last-Event-ID: ${i < 0 ? '(none)' : Buffer.from(raw[i + 1], 'latin1').toString('hex').slice(0, 40)}`);
  }
}
for (const n of ['X', 'Y', 'Z']) {
  await run(n, 'a\u0001b', 'ctrl U+0001');
  await run(n, 'a\u007fb', 'ctrl U+007F');
  await run(n, 'イベント1', 'non-latin1');
  await run(n, 'x'.repeat(20000), 'long 20KB');
}
