// B-034(c)(X) B-088(Z): TLS の握手で止まる相手に、約 10 秒の接続タイムアウトが効くか
import net from 'node:net';
import { load, sleep, record } from './common.mjs';
const sockets = [];
const srv = net.createServer((sock) => sockets.push(sock)); // 受け付けるだけで何も返さない
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const res = {};
for (const n of ['X', 'Z']) {
  const mod = await load(n);
  const s = mod.createEventStream(`https://127.0.0.1:${port}/`, { retryMs: 100000 });
  res[n] = { s, log: record(s) };
}
await sleep(13000);
for (const [n, r] of Object.entries(res)) {
  console.log(n, r.log.join(' | ').slice(0, 300));
  r.s.close();
}
sockets.forEach((s) => s.destroy());
srv.close();
