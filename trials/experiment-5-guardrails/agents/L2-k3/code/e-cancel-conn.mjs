// 二巡目: 送信中の cancel で、接続が実際に切れるか(サーバー側で数える)
// 使い方: node e-cancel-conn.mjs <size>
import http from 'node:http';
import { Q, server, sleep, log, bytes } from './lib.mjs';
const size = Number(process.argv[2] ?? 4 * 1024 * 1024);
const s = await server((req, res) => { req.pause(); }, { raw: true });
const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
q.on('failed', () => {});
const ids = [];
for (let i = 0; i < 4; i++) ids.push(q.add({ name: 'c' + i, data: bytes(size) }));
const busy = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
for (let i = 0; i < 4; i++) {
  await sleep(150);
  q.cancel(ids[i]);
  log('cancel-conn', `after cancel #${i}: server-open=${s.openSockets()} agent-busy=${busy()}`);
}
for (const t of [100, 1000]) { await sleep(t); log('cancel-conn', `+${t}ms server-open=${s.openSockets()} agent-busy=${busy()} connections=${s.connections()}`); }
await s.close();
process.exit(0);
