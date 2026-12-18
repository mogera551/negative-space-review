// C-20: progress のリスナーが書き込みの途中で例外を投げたとき、その試行の書き込みは続くか。
// mode 'default': uncaughtException の受け手なし / 'handler': 受け手あり(条件はこれだけ)。1 MiB、最初の progress で投げる。
import { createUploadQueue, httpServer } from './lib.mjs';
const mode = process.argv[2] ?? 'default';
if (mode === 'handler') process.on('uncaughtException', () => {});
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url });
let n = 0, done = false;
q.on('progress', () => { n++; if (n === 1) throw new Error('progress boom'); });
q.on('done', () => { done = true; });
q.add({ name: 'a', data: new Uint8Array(1024 * 1024) });
process.on('exit', (c) => console.log(mode, 'exit code', c, 'progress events', n, 'done', done, 'server got bytes', srv.reqs[0]?.body ?? 0, 'complete', srv.reqs[0]?.complete ?? false));
await q.onIdle();
await srv.close();
