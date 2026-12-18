// X-09: SPEC-37「リスナーが例外を投げたら、残りのリスナーも呼び、待ち行列の処理も続ける。例外は queueMicrotask で投げ直す
// (Node の既定ではプロセスの uncaughtException になる)」。uncaughtException の受け手を置かない既定の環境で、処理は続くか。
// mode 'default': 受け手なし / 'handler': process.on('uncaughtException') を置く(条件はこれだけ)
// 2 件、concurrency 1。1 件目の done のリスナーが投げる。2 件目が送られ done になるか。
import { createUploadQueue, httpServer } from './lib.mjs';
const mode = process.argv[2] ?? 'default';
if (mode === 'handler') process.on('uncaughtException', (e) => console.log('handler got', e.message));
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => setTimeout(() => { res.writeHead(200); res.end(); }, 50)); });
const q = createUploadQueue({ endpoint: srv.url, concurrency: 1 });
let done = 0, thrown = false;
q.on('done', () => { done++; if (!thrown) { thrown = true; throw new Error('listener boom'); } });
q.on('done', () => console.log('second listener called, done =', done));
q.add({ name: 'a', data: new Uint8Array(1) });
q.add({ name: 'b', data: new Uint8Array(1) });
process.on('exit', (c) => console.log('exit code', c, 'done count', done, 'server requests', srv.reqs.length, 'b complete', srv.reqs[1]?.complete ?? false));
await q.onIdle();
console.log('onIdle resolved');
await srv.close();
