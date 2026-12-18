// Y: 読み取りを止めたサーバーで、送信中の a を取り消したとき、サーバーが a の切断を見る前に同名 b の要求が届くか。
import { makeQueue, rawServer, sleep } from './lib.mjs';
const events = [];
const t0 = Date.now();
let k = 0;
const srv = await rawServer((socket) => {
  const me = ++k;
  events.push(`${Date.now() - t0}ms conn${me} open`);
  socket.once('data', (d) => {
    events.push(`${Date.now() - t0}ms conn${me} ${d.toString('latin1').split('\r\n')[0]}`);
    socket.pause(); // 本文を読まない
  });
  socket.on('close', () => events.push(`${Date.now() - t0}ms conn${me} close`));
  socket.on('end', () => events.push(`${Date.now() - t0}ms conn${me} end`));
});
const q = await makeQueue('Y', { endpoint: srv.url, concurrency: 1 }, { timeoutMs: 5000 });
const a = q.add({ name: 'f', data: new Uint8Array(8 * 1024 * 1024) });
q.add({ name: 'f', data: new Uint8Array(10) });
await sleep(200);
events.push(`${Date.now() - t0}ms cancel(a)`);
q.cancel(a);
await sleep(500);
console.log(events.join('\n'));
srv.close();
process.exit(0);
