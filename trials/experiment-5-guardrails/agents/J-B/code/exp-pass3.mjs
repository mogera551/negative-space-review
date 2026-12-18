// 三巡目。使い方: node exp-pass3.mjs <case>
//  longattempt <X|Y>: 時間切れ 500ms、サーバーは 50ms ごとに読み続け、本文を読み終えたら 200。1 回の試行が時間切れの何倍続くか(B-008, B-081)
//  dup: Y で本文を全部受けて保存した後に応答しないと、時間切れの再送で同じ本文がもう一度届くか(B-028)
import { makeQueue, rawServer, httpServer, record, idleOr, summarize } from './lib.mjs';
const [c, P] = process.argv.slice(2);

if (c === 'longattempt') {
  const srv = await rawServer((socket) => {
    let buf = Buffer.alloc(0);
    let need = -1;
    let got = 0;
    socket.on('data', (d) => {
      if (need < 0) {
        buf = Buffer.concat([buf, d]);
        const i = buf.indexOf('\r\n\r\n');
        if (i >= 0) {
          need = Number(/content-length: *(\d+)/i.exec(buf.subarray(0, i).toString('latin1'))[1]);
          got = buf.length - i - 4;
        }
      } else got += d.length;
      if (need >= 0 && got >= need) socket.write('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
      socket.pause();
      setTimeout(() => socket.resume(), 50);
    });
  });
  const q = await makeQueue(P, { endpoint: srv.url, retries: 0 }, { timeoutMs: 500 });
  const log = record(q);
  const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(4 * 1024 * 1024) });
  await idleOr(q, 60000);
  console.log(P, '1 回の試行にかかった ms:', Date.now() - t0, '(時間切れは 500ms)|', summarize(log).slice(-80));
  srv.close();
}

if (c === 'dup') {
  const bodies = [];
  const srv = await httpServer((req) => {
    let n = 0;
    req.on('data', (d) => (n += d.length));
    req.on('end', () => bodies.push(`${req.url}:${n}`)); // 保存したが応答しない
  });
  const q = await makeQueue('Y', { endpoint: srv.url, retries: 1 }, { timeoutMs: 300 });
  const log = record(q);
  q.add({ name: 'a', data: new Uint8Array(1000) });
  await idleOr(q, 5000);
  console.log('Y サーバーが受け取り終えた本文:', bodies.join(' '), '|', summarize(log));
  srv.close();
}
process.exit(0);
