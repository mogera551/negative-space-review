// (a) 別の realm(vm)の Uint8Array を切り離してから add する → Q2-07 の TypeError になるか
// (b) 本文を読み終える前に 2xx を返すサーバ → done になり、サーバは本文の一部しか受け取っていない
import http from 'node:http';
import vm from 'node:vm';
import { createUploadQueue } from '../target/dist/index.js';

let received = [];
let early = false;
const server = http.createServer((req, res) => {
  const rec = { url: req.url, bytes: 0, len: req.headers['content-length'] };
  received.push(rec);
  if (early) {
    req.once('data', (c) => { rec.bytes += c.length; res.writeHead(201); res.end(); });
    req.on('error', () => {});
    return;
  }
  req.on('data', (c) => (rec.bytes += c.length));
  req.on('end', () => { res.writeHead(200); res.end(); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const endpoint = `http://127.0.0.1:${server.address().port}`;

async function run(label, file) {
  received = [];
  const q = createUploadQueue({ endpoint, retries: 0 });
  const ev = [];
  q.on('progress', (e) => ev.push(`p ${e.sent}/${e.total}`));
  q.on('done', () => ev.push('done'));
  q.on('failed', (e) => ev.push(`failed ${e.error.name}: ${e.error.message}`));
  q.add(file);
  await q.onIdle();
  console.log(`--- ${label}\n events: ${ev.join(', ')}\n server: ${JSON.stringify(received)}`);
}

// (a) 同じ realm で切り離したもの(対照)
const same = new Uint8Array(10);
same.buffer.transfer();
await run('same-realm detached (control)', { name: 'same', data: same });

// (a) 別 realm
const foreign = vm.runInNewContext('new Uint8Array(10)');
foreign.buffer.transfer();
console.log('foreign detached?', foreign.buffer.detached, 'byteLength', foreign.byteLength, 'instanceof ArrayBuffer', foreign.buffer instanceof ArrayBuffer);
await run('cross-realm detached', { name: 'foreign', data: foreign });

// (b)
early = true;
await run('early 2xx before body is read', { name: 'big', data: new Uint8Array(4 * 1024 * 1024) });

server.closeAllConnections();
server.close();
