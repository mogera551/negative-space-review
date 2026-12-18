// pause 中に再送保留だけが残ったとき、プロセスが onIdle 未解決のまま終わるか。
// 使い方: node exp-heldexit.mjs <X|Y|Z> [queued]
import { makeQueue, httpServer } from './lib.mjs';
const [P, mode] = process.argv.slice(2);
const srv = await httpServer((req, res) => {
  req.resume();
  req.on('end', () => {
    res.statusCode = 500;
    res.setHeader('connection', 'close');
    res.end();
    setTimeout(() => srv.close(), 10);
  });
});
const q = await makeQueue(P, { endpoint: srv.url, retries: 3 }, { retryDelay: 200 });
let resolved = false;
let events = [];
q.on('done', () => events.push('done'));
q.on('failed', () => events.push('failed'));
if (mode === 'queued') {
  q.pause();
  q.add({ name: 'a', data: new Uint8Array(1) });
  srv.close();
} else {
  q.add({ name: 'a', data: new Uint8Array(1) });
  setTimeout(() => q.pause(), 100); // 500 を受けた後、再送待ちが明ける前に pause
}
process.on('exit', (code) => console.log(P, mode ?? 'held', 'exit', code, 'onIdle resolved:', resolved, 'events:', events.join(',')));
await q.onIdle();
resolved = true;
