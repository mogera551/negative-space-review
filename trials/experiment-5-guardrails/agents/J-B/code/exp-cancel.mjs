// X B-116: 送信中の A を取り消すと、サーバーが A を処理中のうちに同名 B が始まるか。
// Z B-043: 本文を送り終えて応答待ちの間に cancel すると、サーバーは全部受け取っているのに failed(AbortError)になるか。
import { makeQueue, httpServer, record, idleOr, sleep, summarize } from './lib.mjs';
const [c] = process.argv.slice(2);
const t0 = Date.now();
const ev = [];
const srv = await httpServer((req, res) => {
  let n = 0;
  ev.push(`${Date.now() - t0}ms 届いた ${req.url}`);
  req.on('data', (d) => (n += d.length));
  req.on('end', () => {
    ev.push(`${Date.now() - t0}ms 本文を全部受けた ${req.url} ${n} バイト(保存したとする)`);
    setTimeout(() => {
      if (!res.destroyed) res.end();
    }, 500);
  });
  req.on('close', () => ev.push(`${Date.now() - t0}ms 接続が閉じた ${req.url}`));
});
const P = c === 'X116' ? 'X' : 'Z';
const q = await makeQueue(P, { endpoint: srv.url, concurrency: 1 });
const log = record(q);
const a = q.add({ name: 'f', data: new Uint8Array(1000) });
q.add({ name: c === 'X116' ? 'f' : 'g', data: new Uint8Array(10) });
await sleep(200);
ev.push(`${Date.now() - t0}ms cancel(A)`);
q.cancel(a);
await idleOr(q, 3000);
await sleep(100);
console.log(P, '\n' + ev.join('\n'));
console.log(summarize(log));
srv.close();
process.exit(0);
