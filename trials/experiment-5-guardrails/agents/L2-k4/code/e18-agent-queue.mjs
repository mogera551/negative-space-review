// X-07: グローバル Agent の空き待ちも試行の無通信タイムアウトに数えるか。
// 3 件、concurrency 3、相手は本文の後 200ms で 200、無通信 300ms、retries 0。
// 変える条件は http.globalAgent.maxSockets だけ(mode 'limited' = 1 / 'control' = Infinity)
import http from 'node:http';
import { createUploadQueueWith, httpServer, record, fastDeps } from './lib.mjs';
const mode = process.argv[2] ?? 'limited';
http.globalAgent.maxSockets = mode === 'limited' ? 1 : Infinity;
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => setTimeout(() => { res.writeHead(200); res.end(); }, 200)); });
const q = createUploadQueueWith({ endpoint: srv.url, retries: 0, concurrency: 3 }, fastDeps({ timeoutMs: 300 }));
const ev = record(q);
for (const n of ['a', 'b', 'c']) q.add({ name: n, data: new Uint8Array(1) });
await q.onIdle();
console.log(mode, 'terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2]])), 'server requests', srv.reqs.length, 'urls', srv.reqs.map((r) => r.url).join(','));
await srv.close();
process.exit(0);
