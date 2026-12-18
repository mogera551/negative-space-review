// B-007 B-037 (X) / B-025 B-028 (Z) / B-016 B-044 (Y): 1 つ目のリスナーで close() したとき、残りのリスナーに届くか
import { load, startServer, sse, sleep, errInfo } from './common.mjs';

async function scenario(name, kind) {
  const mod = await load(name);
  const srv = await startServer((req, res, n) => {
    if (kind === 'fatal') {
      res.writeHead(404);
      res.end('nope');
      return;
    }
    sse(res);
    if (kind === 'message') res.write('data: a\n\ndata: b\n\n');
    if (kind === 'error') res.end();
  });
  const s = mod.createEventStream(srv.url, { retryMs: 100000 });
  const log = [];
  const ev = kind === 'fatal' ? 'error' : kind;
  s.on('close', () => log.push(`close rs=${s.readyState}`));
  s.on(ev, (x) => {
    log.push(`L1 ${ev} ${x && x.data !== undefined ? x.data : x ? errInfo(x).slice(0, 60) : ''} rs=${s.readyState} -> close()`);
    s.close();
    log.push(`L1 after close rs=${s.readyState}`);
  });
  s.on(ev, (x) => log.push(`L2 ${ev} ${x && x.data !== undefined ? x.data : x ? errInfo(x).slice(0, 80) : ''} rs=${s.readyState}`));
  await sleep(500);
  s.close();
  await srv.close();
  console.log(`${name} [${kind}]`, log.join(' | '));
}
for (const n of ['X', 'Y', 'Z']) for (const k of ['open', 'message', 'error', 'fatal']) await scenario(n, k);
