// B-033(Z): 途中でソケットを壊したときの code が network か disconnected か
import { load, startServer, sse, sleep, record } from './common.mjs';
const Z = await load('Z');
const srv = await startServer((req, res, n) => {
  sse(res);
  res.write('id: r1\ndata: before\n\n');
  if (n === 0) setTimeout(() => res.socket?.destroy(), 20);
});
const s = Z.createEventStream(srv.url, { retryMs: 20 });
const log = record(s);
await sleep(300);
s.close();
await srv.close();
console.log(log.filter((l) => l.includes('error')).join(' | ').slice(0, 300));
