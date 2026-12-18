// X-10: data が Uint8Array の派生クラス(SPEC-26 は Buffer などの派生を受け付ける)のとき。
// 実装は本文の塊を data.subarray() で切るので、派生クラスの subarray や species コンストラクタが呼ばれる。
// mode 'throws': subarray を上書きして投げる / 'ctor': 引数の違うコンストラクタを持つ派生(species 経由で壊れる)/
//      'buffer': Buffer(対照)/ 'plain': 素の Uint8Array(対照)
import { createUploadQueue, httpServer, record, race } from './lib.mjs';
const mode = process.argv[2] ?? 'throws';
process.on('exit', (c) => console.log(mode, 'exit code', c));
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
class Throwing extends Uint8Array { subarray() { throw new Error('subarray not allowed'); } }
class Named extends Uint8Array { constructor(label) { super(16); this.label = label; } }
let data;
if (mode === 'throws') data = new Throwing(16);
else if (mode === 'ctor') data = new Named('file');
else if (mode === 'buffer') data = Buffer.alloc(16, 1);
else data = new Uint8Array(16);
const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
const ev = record(q);
let addErr = null;
try { q.add({ name: 'a', data }); } catch (e) { addErr = e.name; }
const r = await race(q.onIdle(), 2000);
console.log(mode, 'add threw', addErr, 'onIdle', r, 'server body', srv.reqs[0]?.body ?? 'none', JSON.stringify(ev.map((e) => [e[0], e[2], e[3]])));
await srv.close();
process.exit(0);
