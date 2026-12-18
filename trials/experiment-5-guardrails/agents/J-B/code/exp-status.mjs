// 変わった状態行を返す。本文を全部読んでから応答する。
// 使い方: node exp-status.mjs <X|Y|Z> <variant> [handler]
//  variant: 101up(Upgrade ヘッダーつき 101)/ 101 / 099 / 000 / 1000 / 102loop(102 を 300ms ごとに送り続け、最後は送らない)
//  handler: 'unh' なら unhandledRejection / uncaughtException を受けて記録する
import { makeQueue, rawServer, record, idleOr, sleep, summarize, clientOpen } from './lib.mjs';

const [part, variant, handler] = process.argv.slice(2);
if (handler === 'unh') {
  process.on('unhandledRejection', (e) => console.log('unhandledRejection:', String(e?.message ?? e).slice(0, 120)));
  process.on('uncaughtException', (e) => console.log('uncaughtException:', String(e?.message ?? e).slice(0, 120)));
}
const timers = [];
let conns = 0;
const srv = await rawServer((socket) => {
  conns++;
  let buf = Buffer.alloc(0);
  let need = -1;
  let got = 0;
  let responded = false;
  socket.on('data', (d) => {
    if (responded) return;
    if (need < 0) {
      buf = Buffer.concat([buf, d]);
      const i = buf.indexOf('\r\n\r\n');
      if (i < 0) return;
      need = Number(/content-length: *(\d+)/i.exec(buf.subarray(0, i).toString('latin1'))[1]);
      got = buf.length - i - 4;
    } else got += d.length;
    if (got < need) return;
    responded = true;
    switch (variant) {
      case '101up':
        socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: foo\r\nConnection: Upgrade\r\n\r\n');
        break;
      case '101':
        socket.write('HTTP/1.1 101 Switching Protocols\r\nContent-Length: 0\r\n\r\n');
        break;
      case '102loop':
        socket.write('HTTP/1.1 102 Processing\r\n\r\n');
        timers.push(setInterval(() => socket.writable && socket.write('HTTP/1.1 102 Processing\r\n\r\n'), 300));
        break;
      case 'head404':
        socket.write('HTTP/1.1 404 Not Found\r\nX-A: 1\r\n');
        break;
      default:
        socket.write(`HTTP/1.1 ${variant} Weird\r\nContent-Length: 0\r\n\r\n`);
    }
  });
});
const q = await makeQueue(part, { endpoint: srv.url, concurrency: 1, retries: 1 }, { timeoutMs: 1000, retryDelay: 20 });
const log = record(q);
q.add({ name: 'a', data: new Uint8Array(100) });
const t0 = Date.now();
const resolved = await idleOr(q, 5000);
console.log(JSON.stringify({ part, variant, resolved, ms: Date.now() - t0, conns, clientOpen: clientOpen() }));
console.log(summarize(log));
for (const t of timers) clearInterval(t);
srv.close();
process.exit(0);
