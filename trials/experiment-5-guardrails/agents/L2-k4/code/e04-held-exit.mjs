// W-16: pause 中に再送待ちが明けて再送保留だけが残る。タイマーもソケットもない状態で onIdle() を待つ。公開 API。
// mode: 'held'(500 の後に pause)/ 'control'(pause しない)
import { createUploadQueue, httpServer, record } from './lib.mjs';
const mode = process.argv[2] ?? 'held';
const srv = await httpServer((req, res, i) => { req.resume(); req.on('end', () => { res.writeHead(i === 0 ? 500 : 200, { connection: 'close' }); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url, retries: 2 });
const ev = record(q);
q.on('failed', () => {});
q.add({ name: 'a', data: new Uint8Array(5) });
// 1 回目の試行の応答の後に pause し、サーバを閉じる
const iv = setInterval(() => {
  if (srv.reqs.length >= 1 && srv.reqs[0].complete) {
    clearInterval(iv);
    setTimeout(() => { if (mode === 'held') q.pause(); srv.server.close(); console.log('paused=', mode === 'held'); }, 50);
  }
}, 5);
process.on('exit', (code) => console.log('process exit code', code, 'events', JSON.stringify(ev)));
await q.onIdle();
console.log('onIdle resolved');
