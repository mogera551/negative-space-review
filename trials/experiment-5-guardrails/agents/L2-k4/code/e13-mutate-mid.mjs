// V-02 / N-20: 試行の途中(最初の progress の中)で data を書き換える。サーバが受け取った本文の前半と後半を比べる。公開 API。
// mode 'mid': 途中で 0xAA に書き換え / 'control': 書き換えない
import { createUploadQueue, httpServer } from './lib.mjs';
const mode = process.argv[2] ?? 'mid';
let body;
const srv = await httpServer((req, res) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => { body = Buffer.concat(c); res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url });
const data = new Uint8Array(256 * 1024).fill(1);
let first = true;
q.on('progress', () => { if (first && mode === 'mid') { first = false; data.fill(0xaa); } });
let failed = null; q.on('failed', (e) => { failed = e.error.name; });
q.add({ name: 'a', data });
await q.onIdle();
console.log(mode, 'byte[0]=', body[0], 'byte[65536]=', body[65536], 'byte[last]=', body.at(-1), 'failed=', failed);
await srv.close();
process.exit(0);
