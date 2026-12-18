// X-06: 試行の途中で、長さに追従するビュー(可変長 ArrayBuffer)の data が伸びる。
// 最後の塊の subarray が開始時の total を超え、Content-Length より多く書くか。超えた分が同じ接続の次の要求として読まれるか。
// mode 'grow': 最初の progress で 100KiB → 200KiB に伸ばす(中身は "PUT /smuggled HTTP/1.1..." を含む)/ 'control': 伸ばさない
import { createUploadQueue, httpServer, record, race, delay } from './lib.mjs';
const mode = process.argv[2] ?? 'grow';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const seen = [];
const srv = await httpServer((req, res) => {
  let n = 0;
  req.on('data', (c) => { n += c.length; });
  req.on('end', () => { seen.push(`${req.method} ${req.url} body=${n}`); res.writeHead(200); res.end(); });
});
srv.server.on('clientError', (err, socket) => { seen.push('clientError ' + err.code); socket.destroy(); });
const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
const ev = record(q);
const ab = new ArrayBuffer(100 * 1024 + 10, { maxByteLength: 1024 * 1024 });
const data = new Uint8Array(ab);
data.fill(0x41);
let first = true;
q.on('progress', () => {
  if (first && mode === 'grow') {
    first = false;
    ab.resize(200 * 1024);
    // 開始時の total(102410)の直後に、別の要求に見えるバイト列を置く
    const smuggle = Buffer.from('PUT /smuggled HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n');
    data.set(smuggle, 100 * 1024 + 10);
    data.fill(0x0, 100 * 1024 + 10 + smuggle.length);
  }
});
q.add({ name: 'a', data });
const r = await race(q.onIdle(), 3000);
await delay(300);
const prog = ev.filter((e) => e[0] === 'progress');
console.log(mode, 'onIdle', r, 'progress', JSON.stringify(prog.map((e) => [e[2], e[3]])), 'terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2], e[3]])));
console.log('server saw:', JSON.stringify(seen));
await srv.close();
process.exit(0);
