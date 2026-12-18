// 三巡目 X-05 を公開 API で確かめる: 503 の本文が流れ続けるとき、failed の後に接続が残るか
import http from 'node:http';
import { Q, server, sleep, log, record, bytes } from './lib.mjs';
const busy = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
const s = await server((req, res) => { res.writeHead(503); const t = setInterval(() => res.write('.'), 100); res.on('close', () => clearInterval(t)); });
const q = Q.createUploadQueue({ endpoint: s.endpoint, retries: 1 });
const ev = record(q);
for (let i = 0; i < 3; i++) q.add({ name: 'f' + i, data: bytes(10) });
const t0 = Date.now();
await q.onIdle();
log('X-05 public', 'idle in', Date.now() - t0, 'ms', ev.filter((e) => e[0] === 'failed').map((e) => e[3]).join(','), `agent-busy=${busy()}`);
await sleep(3000);
log('X-05 public', `+3000ms agent-busy=${busy()} server-open=${s.openSockets()}`);
await s.close();
process.exit(0);
