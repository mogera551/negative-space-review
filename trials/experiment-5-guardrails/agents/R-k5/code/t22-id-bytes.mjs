// 末尾や先頭が 0x85/0xA0 などになる id が、通信路で壊れずに届くか(サーバー側で UTF-8 に戻して比べる)。
import { serve, sleep, createEventStream } from './util.mjs';
const ids = ['à', 'Å', 'xà', 'à x', '\u00a0', 'a\u00a0', '\u2028', 'ÿ'];
for (const id of ids) {
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? `id: ${id}\ndata: x\n\n` : '');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 5 });
  let err = null;
  s.on('error', (e) => { if (e.kind === 'network') err = e.cause?.cause?.message ?? e.cause?.message; });
  while (srv.requests.length < 2 && err === null) await sleep(5);
  s.close();
  const raw = srv.requests[1]?.headers['last-event-id'];
  const back = raw === undefined ? undefined : Buffer.from(raw, 'latin1').toString('utf8');
  console.log(JSON.stringify(id).padEnd(12), 'received-back', JSON.stringify(back), back === id ? 'OK' : 'DIFFERS', err ? `network error: ${err}` : '');
  await srv.stop();
}
