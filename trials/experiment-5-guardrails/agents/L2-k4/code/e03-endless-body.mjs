// W-05 / W-06 / N-03: 2xx の状態行とヘッダの後、応答本文が終わらない。公開 API、concurrency 1、5 件。
// mode: 'endless'(本文を終えない)/ 'control'(本文を終える)/ 'endless500'(500 で終わらない本文、retries 0)
import net from 'node:net';
import { createUploadQueue, httpServer, record, race, delay } from './lib.mjs';
const mode = process.argv[2] ?? 'endless';
const status = mode === 'endless500' ? 500 : 200;
const serverSockets = new Set();
const srv = await httpServer((req, res) => {
  serverSockets.add(req.socket);
  req.resume();
  req.on('end', () => {
    res.writeHead(status, { 'content-type': 'text/plain' });
    res.write('x'.repeat(10));
    if (mode === 'control') res.end();
    // endless: 終えない
  });
});
const q = createUploadQueue({ endpoint: srv.url, concurrency: 1, retries: 0 });
const ev = record(q);
for (let i = 0; i < 5; i++) q.add({ name: 'f' + i, data: new Uint8Array(10) });
const r = await race(q.onIdle(), 3000);
await delay(200);
console.log('onIdle:', r, 'terminal:', ev.filter((e) => e[0] !== 'progress').map((e) => e[0] + (e[4] ?? '')).join(','),
  'serverOpenSockets:', srv.openSockets, 'maxOpenSockets(concurrency=1):', srv.maxOpenSockets);
// サーバ側を待ちから外し、クライアント側だけでプロセスが生き続けるかを見る
srv.server.close();
for (const s of serverSockets) s.unref();
const t0 = Date.now();
process.on('exit', () => console.log('process exits naturally after', Date.now() - t0, 'ms'));
