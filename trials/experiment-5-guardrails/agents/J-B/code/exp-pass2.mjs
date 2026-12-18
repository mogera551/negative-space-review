// 二巡目の確かめ。使い方: node exp-pass2.mjs <case>
import { makeQueue, makePublic, httpServer, rawServer, record, idleOr, sleep, summarize } from './lib.mjs';
const [c] = process.argv.slice(2);

if (c === 'names') {
  // X B-084: NFC と NFD の同じ見た目の name が同時に送られるか / X B-089: ../x の送り先 / Z B-044: a/b の送り先
  const open = new Set();
  let maxOpen = 0;
  const srv = await httpServer((req, res) => {
    open.add(req.url);
    maxOpen = Math.max(maxOpen, open.size);
    req.resume();
    req.on('end', () =>
      setTimeout(() => {
        open.delete(req.url);
        res.end();
      }, 200),
    );
  });
  const qx = await makeQueue('X', { endpoint: srv.url, concurrency: 2 });
  qx.add({ name: 'caf\u00e9.txt', data: new Uint8Array(1) });
  qx.add({ name: 'cafe\u0301.txt', data: new Uint8Array(1) });
  await idleOr(qx, 3000);
  console.log('X NFC/NFD 同時に開いた要求の最大数:', maxOpen);
  qx.add({ name: '../user2/a.txt', data: new Uint8Array(1) });
  await idleOr(qx, 3000);
  const qz = await makeQueue('Z', { endpoint: srv.url });
  qz.add({ name: 'a/b.txt', data: new Uint8Array(1) });
  await idleOr(qz, 3000);
  console.log('届いたパス:', srv.reqs.map((r) => r.url).join(' '));
  srv.close();
}

if (c === 'retryafter') {
  // Y B-015 / Z B-087: 429 + Retry-After: 5 の送り直し間隔
  for (const P of ['Y', 'Z']) {
    const times = [];
    const srv = await httpServer((req, res) => {
      times.push(Date.now());
      req.resume();
      req.on('end', () => {
        res.statusCode = 429;
        res.setHeader('retry-after', '5');
        res.end();
      });
    });
    const q = await makePublic(P, { endpoint: srv.url });
    const log = record(q);
    q.add({ name: 'a', data: new Uint8Array(1) });
    await idleOr(q, 20000);
    console.log(P, '429+Retry-After:5 の到着間隔(ms):', times.slice(1).map((t, i) => t - times[i]).join(','), '|', summarize(log));
    srv.close();
  }
}

if (c === 'tls') {
  // Z B-105: https で平文のサーバーに送る(TLS の失敗)と何回試すか
  let conns = 0;
  const srv = await rawServer((socket) => {
    conns++;
    socket.on('data', () => socket.end('HTTP/1.1 400 Bad\r\n\r\n'));
  });
  const q = await makeQueue('Z', { endpoint: `https://127.0.0.1:${srv.port}/up` }, { retryDelay: 10 });
  const log = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await idleOr(q, 5000);
  console.log('Z TLS 失敗: 接続回数', conns, '|', summarize(log));
  srv.close();
}
process.exit(0);
