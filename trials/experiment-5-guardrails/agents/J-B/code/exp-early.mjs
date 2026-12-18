// 早い応答: 本文を読まずに状態行を返し、接続は開けたまま(読み取りも止める)。
// 使い方: node exp-early.mjs <X|Y|Z> <status> [items] [mode]
// mode=keep (既定): 応答後も接続を閉じない。mode=close: 応答後に socket.end()
import { makeQueue, rawServer, record, idleOr, sleep, summarize, clientOpen, clientMaxOpen, clientSockets } from './lib.mjs';

const [part, statusArg = '200', itemsArg = '3', mode = 'keep'] = process.argv.slice(2);
const status = Number(statusArg);
const srv = await rawServer((socket) => {
  let responded = false;
  socket.on('data', () => {
    if (responded) return;
    responded = true;
    socket.write(`HTTP/1.1 ${status} X\r\nContent-Length: 0\r\n\r\n`);
    if (mode === 'close') socket.end();
    else if (mode === 'destroy') socket.destroy();
    else socket.pause();
  });
});
const q = await makeQueue(part, { endpoint: srv.url, concurrency: 1, retries: 2 }, { timeoutMs: 1500, retryDelay: 20 });
const log = record(q);
const big = new Uint8Array(8 * 1024 * 1024);
const n = Number(itemsArg);
for (let i = 0; i < n; i++) q.add({ name: 'same', data: big });
const resolved = await idleOr(q, 15000);
await sleep(300);
console.log(JSON.stringify({ part, status, mode, resolved, clientOpenAfterIdle: clientOpen(), clientMaxOpen: clientMaxOpen(), bytesWritten: [...clientSockets].map(s=>s.bytesWritten) }));
console.log(summarize(log));
await sleep(2500);
console.log('2.8s 後に開いているクライアント接続:', clientOpen());
srv.close();
process.exit(0);
