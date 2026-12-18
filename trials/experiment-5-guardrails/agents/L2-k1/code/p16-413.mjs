// 三巡目: 早い 413(送り直さない失敗)で決着した後も、残りの本文を送り続けるか(X-09 の失敗側)。
import { server, queue, record, sleep } from './h.mjs';
const srv = await server((req, res) => { res.writeHead(413); res.flushHeaders(); req.pause(); const t = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 5); }, 50); req.on('end', () => { clearInterval(t); res.end(); }); });
const q = queue({ endpoint: srv.url, concurrency: 1 }, { idle: 1000 });
const ev = record(q);
for (const n of ['a', 'b', 'c']) q.add({ name: n, data: new Uint8Array(16 * 1024 * 1024) });
await q.onIdle();
console.log('413 early: failed', ev.filter((e) => e[0] === 'failed').length, 'openAtIdle', srv.open, 'maxOpen', srv.maxOpen, 'bytes', JSON.stringify(srv.log.map((r) => r.bytes)));
await sleep(1500);
console.log('after 1.5s bytes', JSON.stringify(srv.log.map((r) => r.bytes)));
srv.close();
process.exit();
