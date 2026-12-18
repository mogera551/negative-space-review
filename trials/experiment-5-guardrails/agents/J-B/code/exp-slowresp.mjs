// 本文を全部読んでから応答し、応答本文を終えない(stall: 1 バイトだけ / trickle: 300ms ごとに 1 バイト)。
// 使い方: node exp-slowresp.mjs <X|Y|Z> <status> <stall|trickle> [items]
import { makeQueue, rawServer, record, idleOr, sleep, summarize, clientOpen } from './lib.mjs';

const [part, statusArg = '200', mode = 'stall', itemsArg = '3'] = process.argv.slice(2);
const status = Number(statusArg);
const timers = [];
const srv = await rawServer((socket) => {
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
      const head = buf.subarray(0, i).toString('latin1');
      need = Number(/content-length: *(\d+)/i.exec(head)[1]);
      got = buf.length - i - 4;
    } else got += d.length;
    if (got >= need) {
      responded = true;
      socket.write(`HTTP/1.1 ${status} X\r\nContent-Length: 1000000\r\n\r\nA`);
      if (mode === 'trickle') timers.push(setInterval(() => socket.writable && socket.write('B'), 300));
    }
  });
});
const q = await makeQueue(part, { endpoint: srv.url, concurrency: 1, retries: 1 }, { timeoutMs: 1000, retryDelay: 20 });
const log = record(q);
const n = Number(itemsArg);
for (let i = 0; i < n; i++) q.add({ name: `f${i}`, data: new Uint8Array(1000) });
const resolved = await idleOr(q, 6000);
console.log(JSON.stringify({ part, status, mode, resolved, clientOpenAtEnd: clientOpen() }));
console.log(summarize(log));
await sleep(3000);
console.log('3 秒後に開いているクライアント接続:', clientOpen());
for (const t of timers) clearInterval(t);
srv.close();
process.exit(0);
