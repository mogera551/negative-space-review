// X-10 の続き: uncaughtException の受け手を置いた環境で、subarray が投げる派生クラスを add した後、
// 待ち行列はどうなるか(onIdle の出口、後続のファイル、作りかけの要求のタイマー)。差し替え口で無通信 300ms。
// mode 'throws' / 'control'(素の Uint8Array。条件はこれだけ)
import { createUploadQueueWith, httpServer, record, race, delay, fastDeps } from './lib.mjs';
const mode = process.argv[2] ?? 'throws';
const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(`${e.name}: ${e.message}`));
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
class Throwing extends Uint8Array { subarray() { throw new Error('subarray not allowed'); } }
const q = createUploadQueueWith({ endpoint: srv.url, retries: 0, concurrency: 1 }, fastDeps({ timeoutMs: 300 }));
const ev = record(q);
q.add({ name: 'a', data: mode === 'throws' ? new Throwing(16) : new Uint8Array(16) });
q.add({ name: 'b', data: new Uint8Array(16) });
const r = await race(q.onIdle(), 1500);
await delay(100);
console.log(mode, 'onIdle', r, 'server requests', srv.reqs.length, 'complete', srv.reqs.map((x) => x.complete).join(','), 'events', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2]])));
console.log(mode, 'uncaught', JSON.stringify(uncaught));
await srv.close();
process.exit(0);
