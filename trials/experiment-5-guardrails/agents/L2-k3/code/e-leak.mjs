// X-01 / X-02: 本文を送り切る前に応答が来たとき、接続が閉じられずに残るか
import http from 'node:http';
import { Q, createUploadQueueWith, server, sleep, log, record, bytes } from './lib.mjs';
const mode = process.argv[2] ?? 'early403';
const timeoutMs = Number(process.argv[3] ?? 1500);
const size = Number(process.argv[4] ?? 4 * 1024 * 1024);
const handlers = {
  early403: (req, res) => { res.statusCode = 403; res.end('no'); },
  early200: (req, res) => { res.end('ok'); },
  // 対照: 本文を読み切ってから 403
  late403: null,
};
let s;
if (mode === 'late403') s = await server((req, res) => { res.statusCode = 403; res.end('no'); });
else s = await server(handlers[mode], { raw: true });
const opts = { endpoint: s.endpoint, concurrency: 1, retries: 0 };
const q = timeoutMs === 30000 ? Q.createUploadQueue(opts) : createUploadQueueWith(opts, { timeoutMs });
const ev = record(q);
for (let i = 0; i < 5; i++) q.add({ name: 'f' + i, data: bytes(size) });
await q.onIdle();
const sum = ev.filter((e) => e[0] !== 'progress').map((e) => e[0] + (e[3] ? '/' + e[3] : '')).join(',');
const agentSockets = () => Object.values(http.globalAgent.sockets).reduce((a, l) => a + l.length, 0);
const agentFree = () => Object.values(http.globalAgent.freeSockets).reduce((a, l) => a + l.length, 0);
log(mode, `timeoutMs=${timeoutMs} size=${size}`, sum);
for (const t of [0, 1000, 3000, 6000, 12000, 35000]) {
  if (timeoutMs !== 30000 && t > 12000) break;
  await sleep(t === 0 ? 0 : t - (globalThis.prev ?? 0)); globalThis.prev = t;
  log(mode, `t+${t}ms server-open=${s.openSockets()} agent-busy=${agentSockets()} agent-free=${agentFree()}`);
}
await s.close();
process.exit(0);
