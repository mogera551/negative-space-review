// 四巡目。使い方: node exp-pass4.mjs <case>
//  X002: subarray が投げる派生の後ろに普通のファイルを足すと、それも始まらないか(B-002 の「後続も始まらない」)
//  X053: 縮んだ data の無限ループ中に、利用者の setTimeout からの cancel が動くか(B-053)
//  Z045: globalAgent.maxSockets=1 で早い応答の接続が漏れた後、次のファイルが止まったままになるか(B-045)
//  Y067: 404 の状態行だけ送って接続を切ると ECONNRESET 系で送り直すか(B-067)
import http from 'node:http';
import { makeQueue, rawServer, httpServer, record, idleOr, sleep, summarize } from './lib.mjs';
const [c] = process.argv.slice(2);

if (c === 'X002') {
  process.on('uncaughtException', (e) => console.log('uncaughtException:', e.message));
  const srv = await httpServer((req, res) => {
    req.resume();
    req.on('end', () => res.end());
  });
  const q = await makeQueue('X', { endpoint: srv.url, concurrency: 2 });
  const log = record(q);
  class Evil extends Uint8Array {
    subarray() {
      throw new Error('boom');
    }
  }
  q.add({ name: 'evil', data: new Evil(4) });
  q.add({ name: 'normal', data: new Uint8Array(4) });
  const resolved = await idleOr(q, 2000);
  console.log('X B-002: onIdle', resolved, '| サーバーに届いた要求:', srv.reqs.map((r) => r.url).join(' ') || '(なし)', '|', summarize(log));
  // pump の契機を増やす: もう 1 つ足す
  q.add({ name: 'normal2', data: new Uint8Array(4) });
  await sleep(500);
  console.log('もう 1 つ足した後に届いた要求:', srv.reqs.map((r) => r.url).join(' ') || '(なし)');
  srv.close();
}

if (c === 'X053') {
  const srv = await rawServer(() => {});
  const q = await makeQueue('X', { endpoint: srv.url });
  const ab = new ArrayBuffer(300000, { maxByteLength: 600000 });
  let id;
  let count = 0;
  let cancelled = false;
  setTimeout(() => {
    cancelled = true;
    console.log('利用者のタイマーが動いた(progress', count, '回の時点)');
    q.cancel(id);
  }, 50);
  q.on('progress', (e) => {
    count++;
    if (count === 1 && e.sent > 0) ab.resize(1000);
    if (count === 300000) {
      console.log('X B-053: progress 30 万回。50ms のタイマーは動いたか:', cancelled);
      process.exit(0);
    }
  });
  id = q.add({ name: 'a', data: new Uint8Array(ab) });
  await sleep(3000);
  console.log('3 秒たった。progress', count, '回');
}

if (c === 'Z045') {
  http.globalAgent.maxSockets = 1;
  let k = 0;
  const srv = await rawServer((socket) => {
    k++;
    let responded = false;
    socket.on('data', () => {
      if (!responded) {
        responded = true;
        socket.write('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
      }
      socket.pause();
    });
  });
  const q = await makeQueue('Z', { endpoint: srv.url, concurrency: 1, retries: 0 }, { timeoutMs: 500 });
  const log = record(q);
  q.add({ name: 'big', data: new Uint8Array(8 * 1024 * 1024) });
  q.add({ name: 'small', data: new Uint8Array(10) });
  const resolved = await idleOr(q, 4000);
  console.log('Z B-045: 4 秒で onIdle', resolved, '| 接続数', k, '|', summarize(log));
  srv.close();
}

if (c === 'Y067') {
  const srv = await rawServer((socket) => {
    socket.on('data', () => {
      socket.write('HTTP/1.1 404 Not Found\r\n');
      setTimeout(() => socket.destroy(), 20);
    });
  });
  const q = await makeQueue('Y', { endpoint: srv.url, retries: 1 });
  const log = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  await idleOr(q, 3000);
  console.log('Y B-067(切断):', summarize(log));
  srv.close();
}
process.exit(0);
