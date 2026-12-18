// 早い応答の後もサーバーが本文をゆっくり読み続ける場合。
// 部品が決着の後も本文を書き続けるか、onIdle の後も要求が開いているか、concurrency を超えるか。
// 使い方: node exp-early-read.mjs <X|Y|Z> <status>
import { makeQueue, rawServer, record, idleOr, sleep, summarize, clientOpen, clientMaxOpen, clientSockets } from './lib.mjs';

const [part, statusArg = '200', mode = 'full'] = process.argv.slice(2);
const status = Number(statusArg);
const perConn = [];
const srv = await rawServer((socket) => {
  const rec = { got: 0, path: '' };
  perConn.push(rec);
  let responded = false;
  socket.on('data', (d) => {
    rec.got += d.length;
    if (!rec.path) rec.path = d.toString('latin1').split('\r\n')[0];
    if (!responded) {
      responded = true;
      socket.write(mode === 'partial' ? `HTTP/1.1 ${status} X\r\nContent-Length: 100\r\n\r\nA` : `HTTP/1.1 ${status} X\r\nContent-Length: 0\r\n\r\n`);
    }
    // ゆっくり読む: 1 回読むごとに 30 ms 止める
    socket.pause();
    setTimeout(() => socket.resume(), 30);
  });
});
let maxActiveWriting = 0;
const q = await makeQueue(part, { endpoint: srv.url, concurrency: 1, retries: 2 }, { timeoutMs: 1500, retryDelay: 20 });
const log = record(q);
const big = new Uint8Array(4 * 1024 * 1024);
for (let i = 0; i < 3; i++) q.add({ name: 'same', data: big });
const iv = setInterval(() => (maxActiveWriting = Math.max(maxActiveWriting, clientOpen())), 5);
const resolved = await idleOr(q, 20000);
const atIdle = { clientOpen: clientOpen(), bytesWritten: [...clientSockets].map((s) => s.bytesWritten) };
await sleep(1000);
clearInterval(iv);
console.log(JSON.stringify({ part, status, mode, resolved, atIdle, after1s: [...clientSockets].map((s) => s.bytesWritten), maxOpenClient: Math.max(maxActiveWriting, clientMaxOpen()) }));
console.log('server per conn:', JSON.stringify(perConn));
console.log(summarize(log));
srv.close();
process.exit(0);
