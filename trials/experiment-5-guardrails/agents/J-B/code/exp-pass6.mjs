// 六巡目。使い方: node exp-pass6.mjs <case>
//  X108: 伸びた data の余りに書いた「PUT /evil」を、本物の http サーバーが別の要求として受けるか(B-053, B-108)
//  size <Y|Z|X>: 本文を読まずに 413 を返してすぐ接続を壊すサーバーで、本文 10 バイトと 5MB で結果が変わるか(B-112, B-113)
//  Z094: emit の途中で off したリスナーが、その回に呼ばれるか(B-094)
//  Z073: 本文を全部受けてから応答せずに接続を壊すと、同じ name に何回 PUT して failed になるか(B-073)
import net from 'node:net';
import { makeQueue, httpServer, rawServer, record, idleOr, sleep, summarize } from './lib.mjs';
const [c, P] = process.argv.slice(2);

if (c === 'X108') {
  const srv = await httpServer((req, res) => {
    req.resume();
    req.on('end', () => setTimeout(() => res.end(), 50));
  });
  srv.server.on('clientError', (e, socket) => {
    console.log('server clientError:', e.code);
    socket.destroy();
  });
  const q = await makeQueue('X', { endpoint: srv.url });
  const ab = new ArrayBuffer(100000, { maxByteLength: 600000 });
  let first = true;
  q.on('progress', (e) => {
    if (first && e.sent > 0) {
      first = false;
      ab.resize(200000);
      const tail = Buffer.from('PUT /evil HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n');
      new Uint8Array(ab).fill(0x20, 100000);
      new Uint8Array(ab).set(tail, 100000);
    }
  });
  q.add({ name: 'a', data: new Uint8Array(ab) });
  await idleOr(q, 3000);
  await sleep(300);
  console.log('X B-108: サーバーが受けた要求:', srv.reqs.map((r) => r.method + ' ' + r.url).join(' | '));
  srv.close();
}

if (c === 'size') {
  for (const size of [10, 5 * 1024 * 1024]) {
    const srv = await rawServer((socket) => {
      socket.once('data', () => {
        socket.write('HTTP/1.1 413 Payload Too Large\r\nContent-Length: 0\r\n\r\n');
        socket.destroy();
      });
    });
    const q = await makeQueue(P, { endpoint: srv.url, retries: 1 });
    const log = record(q);
    q.add({ name: 'a', data: new Uint8Array(size) });
    await idleOr(q, 4000);
    const last = log.at(-1);
    console.log(P, '本文', size, 'バイト →', last.slice(0, 4).join(' '));
    srv.close();
  }
}

if (c === 'Z094') {
  const srv = await httpServer((req, res) => {
    req.resume();
    req.on('end', () => res.end());
  });
  const q = await makeQueue('Z', { endpoint: srv.url });
  const calls = [];
  const second = () => calls.push('second');
  q.on('done', () => {
    calls.push('first');
    q.off('done', second);
  });
  q.on('done', second);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await idleOr(q, 2000);
  console.log('Z B-094: 1 番目の中で 2 番目を off した回に呼ばれたもの:', calls.join(','));
  srv.close();
}

if (c === 'Z073') {
  let n = 0;
  const srv = await rawServer((socket) => {
    let got = 0;
    socket.on('data', (d) => {
      got += d.length;
      if (got > 200) {
        n++;
        socket.destroy(); // 保存し終えたが応答を返さずに切れた
      }
    });
  });
  const q = await makeQueue('Z', { endpoint: srv.url });
  const log = record(q);
  q.add({ name: 'f', data: new Uint8Array(100) });
  await idleOr(q, 4000);
  console.log('Z B-073: 本文を全部受けた回数', n, '|', summarize(log));
  srv.close();
}
process.exit(0);
