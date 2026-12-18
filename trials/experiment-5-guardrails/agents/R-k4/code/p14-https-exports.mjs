// (a) https: の endpoint を平文の HTTP サーバに向ける → TLS の失敗。再送されるか(SPEC-28)、error は何か(SPEC-36)
// (b) 公開しているもの(SPEC-41)
import http from 'node:http';
import * as mod from '../target/dist/index.js';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

console.log('(b) exports:', Object.keys(mod));
let conns = 0;
const server = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
server.on('connection', () => (conns += 1));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueueWith({ endpoint: `https://127.0.0.1:${server.address().port}/`, retries: 2 }, { ...defaultDeps, retryDelayMs: () => 5 });
q.on('failed', (e) => console.log('(a) failed', e.error.name, e.error.code, e.error.message));
q.on('done', () => console.log('(a) done'));
q.add({ name: 'x', data: new Uint8Array(5) });
await q.onIdle();
console.log('(a) connections', conns);
server.closeAllConnections();
server.close();
