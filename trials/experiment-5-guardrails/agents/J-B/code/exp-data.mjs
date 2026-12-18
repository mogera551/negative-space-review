// data を送信中に変える・変わった data を渡す。
// 使い方: node exp-data.mjs <X|Y|Z> <variant> [unh]
//  detach: 最初の progress(sent>0)で ArrayBuffer を transfer して切り離す
//  realm: 別の realm(vm)で作った Uint8Array を切り離してから add
//  shrink / grow: resizable ArrayBuffer の長さ追従ビューを、最初の progress で縮める / 伸ばす
//  evil: subarray が投げる Uint8Array の派生
//  mutate: 最初の progress で中身を 0xFF に書き換える
import vm from 'node:vm';
import { makeQueue, rawServer, record, idleOr, sleep, summarize } from './lib.mjs';

const [part, variant, unh] = process.argv.slice(2);
if (unh === 'unh') {
  process.on('unhandledRejection', (e) => console.log('unhandledRejection:', String(e?.message ?? e).slice(0, 120)));
  process.on('uncaughtException', (e) => console.log('uncaughtException:', String(e?.message ?? e).slice(0, 120)));
}
const received = [];
const srv = await rawServer((socket) => {
  let buf = Buffer.alloc(0);
  const rec = { cl: -1, body: 0, ff: 0, zero: 0, extra: '' };
  received.push(rec);
  let headEnd = -1;
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    if (headEnd < 0) {
      headEnd = buf.indexOf('\r\n\r\n');
      if (headEnd < 0) return;
      rec.cl = Number(/content-length: *(\d+)/i.exec(buf.subarray(0, headEnd).toString('latin1'))[1]);
    }
    const body = buf.subarray(headEnd + 4);
    rec.body = body.length;
    if (body.length >= rec.cl && !rec.responded) {
      rec.responded = true;
      const b = body.subarray(0, rec.cl);
      rec.ff = b.filter((x) => x === 0xff).length;
      rec.zero = b.filter((x) => x === 0).length;
      setTimeout(() => {
        rec.extra = buf.subarray(headEnd + 4 + rec.cl, headEnd + 4 + rec.cl + 40).toString('latin1');
        socket.write('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
      }, 100);
    }
  });
});
const q = await makeQueue(part, { endpoint: srv.url, concurrency: 1, retries: 1 }, { timeoutMs: 1000, retryDelay: 20 });
const log = record(q);
let data;
let onFirst = () => {};
let ab;
switch (variant) {
  case 'detach':
    data = new Uint8Array(1024 * 1024);
    onFirst = () => data.buffer.transfer();
    break;
  case 'realm':
    data = vm.runInNewContext('const u = new Uint8Array(1000); u.buffer.transfer(); u');
    break;
  case 'shrink':
    ab = new ArrayBuffer(300000, { maxByteLength: 600000 });
    data = new Uint8Array(ab);
    onFirst = () => ab.resize(1000);
    break;
  case 'grow':
    ab = new ArrayBuffer(100000, { maxByteLength: 600000 });
    data = new Uint8Array(ab);
    onFirst = () => {
      ab.resize(200000);
      new Uint8Array(ab).fill(0x41, 100000);
      const tail = Buffer.from('\r\n\r\nPUT /evil HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n');
      new Uint8Array(ab).set(tail, 100000);
    };
    break;
  case 'evil': {
    class Evil extends Uint8Array {
      subarray() {
        throw new Error('boom from subarray');
      }
    }
    data = new Evil(10);
    break;
  }
  case 'mutate':
    data = new Uint8Array(1024 * 1024);
    onFirst = () => data.fill(0xff);
    break;
}
let first = true;
let progressCount = 0;
q.on('progress', (e) => {
  progressCount++;
  if (progressCount > 100000) {
    console.log('progress が 10 万回を超えた: sent', e.sent, 'total', e.total);
    process.exit(3);
  }
  if (first && e.sent > 0) {
    first = false;
    onFirst();
  }
});
let id;
try {
  id = q.add({ name: 'a', data });
} catch (e) {
  console.log('add threw', e.name, e.message);
}
const t0 = Date.now();
const resolved = await idleOr(q, 4000);
console.log(JSON.stringify({ part, variant, resolved, ms: Date.now() - t0, progressCount, received }));
console.log(summarize(log).slice(0, 600));
srv.close();
process.exit(0);
