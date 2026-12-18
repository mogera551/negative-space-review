// 公開 API(既定 30 秒の無通信タイムアウト)で、待ちの出口を 40 秒観測する
// X-03: 101 応答 / W-13: 2xx の後 10 秒ごとに 1 バイト流し続ける / 対照: 2xx の後に止まる
import { Q, server, tcp, sleep, log, record, within, bytes } from './lib.mjs';
const t101 = await tcp((c) => { c.once('data', () => c.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: foo\r\nConnection: Upgrade\r\n\r\n')); });
const sTrickle = await server((req, res) => { res.writeHead(200); const t = setInterval(() => res.write('.'), 10000); res.write('.'); res.on('close', () => clearInterval(t)); });
const sStop = await server((req, res) => { res.writeHead(200); res.write('.'); });
const qs = {
  '101': Q.createUploadQueue({ endpoint: `http://127.0.0.1:${t101.port}/up`, retries: 0 }),
  trickle: Q.createUploadQueue({ endpoint: sTrickle.endpoint, retries: 0 }),
  stopControl: Q.createUploadQueue({ endpoint: sStop.endpoint, retries: 0 }),
};
const evs = {};
const ids = {};
const t0 = Date.now();
for (const [k, q] of Object.entries(qs)) { evs[k] = record(q); ids[k] = q.add({ name: 'f', data: bytes(10) }); q.on('failed', () => log(k, 'failed at', Date.now() - t0, 'ms')); q.on('done', () => log(k, 'done at', Date.now() - t0, 'ms')); }
await sleep(42000);
for (const [k, q] of Object.entries(qs)) log(k, 'after 42s onIdle =', await within(q.onIdle(), 10), JSON.stringify(evs[k].filter((e) => e[0] !== 'progress')));
for (const [k, q] of Object.entries(qs)) { const r = q.cancel(ids[k]); log(k, 'cancel ->', r, 'onIdle', await within(q.onIdle(), 50)); }
process.exit(0);
