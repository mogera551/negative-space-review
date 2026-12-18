// V-04: 試行の途中(塊と塊の間)で ArrayBuffer を切り離す。公開 API(createUploadQueue)で。
// 引数 'control' なら、試行開始前に切り離す(仕様 Q2-07 の経路)。
import { createUploadQueue, httpServer, record, race, delay } from './lib.mjs';
const mode = process.argv[2] ?? 'mid';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url, retries: 1 });
const data = new Uint8Array(1024 * 1024);
const ev = record(q);
let first = true;
q.on('progress', () => { if (mode === 'mid' && first) { first = false; data.buffer.transfer(); console.log('transferred after first progress'); } });
const id = q.add({ name: 'a', data });
if (mode === 'control') { data.buffer.transfer(); console.log('transferred before start'); }
const r = await race(q.onIdle(), 3000);
console.log('onIdle:', r, 'requests:', srv.reqs.length, 'events:', JSON.stringify(ev.slice(-3)), 'count', ev.length);
await srv.close();
process.exit(0);
