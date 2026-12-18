// 二巡目: 新しく探す筋。case 名を引数で選ぶ。
import { server, queue, record, withTimeout, sleep, createQueueWith, defaultInternals } from './h.mjs';
const c = process.argv[2];
const out = {};
if (c === 'hdrOverflow' || c === 'hdrOverflowCtl') {
  // 404 の状態行の後、ヘッダーが 100 KB(Node の既定の上限 16 KB を超える)。対照は 1 KB
  const size = c === 'hdrOverflow' ? 100_000 : 1000;
  const srv = await server((req) => { req.resume(); req.on('end', () => req.socket.end(`HTTP/1.1 404 NF\r\nX-a: ${'a'.repeat(size)}\r\nContent-Length: 0\r\n\r\n`)); });
  const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.requests = srv.log.length;
  out.events = ev.filter((e) => e[0] !== 'progress').map((e) => e.slice(0, 3).concat(e[4] ?? []));
  srv.close();
}
if (c === 'port0') {
  const q = queue({ endpoint: 'http://127.0.0.1:0/', retries: 1 }, { idle: 300 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  out.events = ev.filter((e) => e[0] !== 'progress');
}
if (c === 'uploadAfterDone' || c === 'uploadAfterDoneCtl') {
  // 早い 200 の後も、残りの本文を送り続けるか。サーバーは 200 のヘッダーを先に返し、本文をゆっくり読む
  const srv = await server((req, res, i) => {
    if (c === 'uploadAfterDoneCtl') { req.resume(); req.on('end', () => res.end()); return; }
    res.writeHead(200); res.flushHeaders();
    req.pause();
    const t = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 5); }, 50);
    req.on('end', () => { clearInterval(t); res.end(); });
  });
  const q = queue({ endpoint: srv.url, concurrency: 1 }, { idle: 1000 });
  const ev = record(q);
  for (const n of ['a', 'b', 'c']) q.add({ name: n, data: new Uint8Array(16 * 1024 * 1024) });
  out.onIdle = await withTimeout(q.onIdle(), 5000);
  out.done = ev.filter((e) => e[0] === 'done').length;
  out.openAtIdle = srv.open;
  out.maxOpen = srv.maxOpen;
  out.serverBytesAtIdle = srv.log.map((r) => r.bytes);
  await sleep(1000);
  out.serverBytesAfter1s = srv.log.map((r) => r.bytes);
  srv.close();
}
if (c === 'manySame' || c === 'manyDiff') {
  // 送信中の項目と同じ name の項目を大量に add したときの時間(対照は name が全部違う)
  const q = createQueueWith({ endpoint: 'http://h', concurrency: 1 }, { ...defaultInternals(), transport: () => new Promise(() => {}) });
  q.add({ name: 'x', data: new Uint8Array(0) });
  for (const n of [5000, 10000, 20000]) {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) q.add({ name: c === 'manySame' ? 'x' : `n${n}-${i}`, data: new Uint8Array(0) });
    out[`add${n}ms`] = Math.round(performance.now() - t0);
  }
}
console.log(c, JSON.stringify(out));
process.exit();
