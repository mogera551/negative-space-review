// リダイレクト: 追従して開くか、再接続先はどこか、Last-Event-ID は届くか、3xx の最終応答は致命的か
import { startServer, sse, record, createEventStream, sleep } from './lib.mjs';

const server = await startServer((req, res) => {
  if (req.url === '/events') { res.writeHead(307, { location: '/real' }).end(); return; }
  sse(res);
  res.end('id: r1\ndata: hi\n\n');
});
const s = createEventStream(server.url, { retryMs: 30 });
const log = record(s);
await sleep(150);
s.close();
console.log('log types:', JSON.stringify(log.map((l) => l[0])));
console.log('requests:', JSON.stringify(server.reqs.slice(0, 4).map((r) => [r.url, r.headers['last-event-id'] ?? null])));
await server.close();

const sv2 = await startServer((_q, res) => res.writeHead(302).end()); // Location なしの 3xx
const s2 = createEventStream(sv2.url, { retryMs: 30 });
const log2 = record(s2);
await sleep(100);
console.log('302 without Location:', JSON.stringify(log2));
await sv2.close();
