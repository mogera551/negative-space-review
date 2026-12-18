// X-08: ソケットが割り当てられる前(Agent の空き待ち)に、progress が進むか。SPEC-35「sent はソケットに渡し終えたバイト数」
// concurrency 2、maxSockets 1(mode 'limited')/ Infinity('control')。b は 1 MiB。相手は a の応答を 1 秒遅らせる。
import http from 'node:http';
import { createUploadQueueWith, httpServer, record, delay, fastDeps } from './lib.mjs';
const mode = process.argv[2] ?? 'limited';
http.globalAgent.maxSockets = mode === 'limited' ? 1 : Infinity;
const arrive = {};
const t0 = Date.now();
const srv = await httpServer((req, res) => {
  arrive[req.url] = Date.now() - t0;
  req.resume();
  req.on('end', () => setTimeout(() => { res.writeHead(200); res.end(); }, req.url === '/a' ? 1000 : 0));
});
const q = createUploadQueueWith({ endpoint: srv.url, retries: 0, concurrency: 2 }, fastDeps({ timeoutMs: 5000 }));
const prog = [];
q.on('progress', (e) => prog.push([e.id === bId ? 'b' : 'a', e.sent, e.total, Date.now() - t0]));
q.add({ name: 'a', data: new Uint8Array(1) });
const bId = q.add({ name: 'b', data: new Uint8Array(1024 * 1024) });
await delay(500);
const bBefore = prog.filter((p) => p[0] === 'b');
console.log(mode, 'at 500ms: b progress events', bBefore.length, 'last', JSON.stringify(bBefore.at(-1)), 'b arrived at server?', arrive['/b'] ?? 'no');
await q.onIdle();
console.log(mode, 'b arrived at', arrive['/b'], 'ms; b first progress at', prog.find((p) => p[0] === 'b')?.[3], 'ms');
await srv.close();
process.exit(0);
