// X-05: isDetached は `buffer instanceof ArrayBuffer` で判定する。別 realm(vm)の Uint8Array を add し、
// 試行の開始前に切り離す。mode 'realm': 別 realm / 'control': 同じ realm(仕様 Q2-07 の経路)
import vm from 'node:vm';
import { createUploadQueue, httpServer, record, race } from './lib.mjs';
const mode = process.argv[2] ?? 'realm';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
const ev = record(q);
const data = mode === 'realm' ? vm.runInNewContext('new Uint8Array(8)') : new Uint8Array(8);
q.add({ name: 'a', data });
data.buffer.transfer();
const r = await race(q.onIdle(), 2000);
console.log(mode, 'onIdle', r, 'requests', srv.reqs.length, JSON.stringify(ev));
process.exit(0);
