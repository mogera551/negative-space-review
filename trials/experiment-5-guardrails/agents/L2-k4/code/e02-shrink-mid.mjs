// V-03 / N-06: 試行の途中で可変長 ArrayBuffer を縮める。公開 API で。
// mode: 'track'(長さ追従ビュー)/ 'fixed'(固定長ビュー)/ 'control'(縮めない)
import { createUploadQueue, httpServer, record, race } from './lib.mjs';
const mode = process.argv[2] ?? 'track';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
const ab = new ArrayBuffer(256 * 1024, { maxByteLength: 1024 * 1024 });
const data = mode === 'fixed' ? new Uint8Array(ab, 0, 256 * 1024) : new Uint8Array(ab);
let n = 0;
q.on('progress', (e) => { n++; if (n === 1 && mode !== 'control') { ab.resize(100 * 1024); } if (n < 6 || n % 100000 === 0) console.log('progress', e.sent, e.total, 'n=', n); });
const ev = record(q);
q.add({ name: 'a', data });
const r = await race(q.onIdle(), 3000);
console.log('onIdle:', r, 'progressCount:', n, 'server got bytes:', srv.reqs[0]?.body, 'complete:', srv.reqs[0]?.complete, 'last:', JSON.stringify(ev.filter(x => x[0] !== 'progress')));
process.exit(0);
