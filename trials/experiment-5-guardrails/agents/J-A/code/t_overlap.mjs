// B-015(Y) B-077(X): retryMs 0 で 503 と終わらない本文を返すと、サーバー側で接続が重なるか
// B-046(X): signal を落とす fetch で、OPEN の close() 後も接続が残るか
import { load, startServer, sse, sleep } from './common.mjs';

for (const n of ['X', 'Y', 'Z']) {
  const mod = await load(n);
  const srv = await startServer((req, res) => {
    res.writeHead(503, { 'content-type': 'text/plain' });
    res.write('x'.repeat(1000)); // 本文を終えない
  });
  const s = mod.createEventStream(srv.url, { retryMs: 0 });
  await sleep(300);
  s.close();
  await sleep(100);
  console.log(`${n} 503+endless body retryMs 0: reqs=${srv.reqs.length} maxConcurrentOpenAtServer=${srv.maxOpen} openAfterClose=${srv.open}`);
  await srv.close();
}

const realFetch = globalThis.fetch;
for (const n of ['X', 'Y', 'Z']) {
  const mod = await load(n);
  let closed = false;
  const srv = await startServer((req, res) => {
    sse(res);
    res.write('data: a\n\n');
    req.socket.on('close', () => (closed = true));
    const iv = setInterval(() => res.write('data: tick\n\n'), 50);
    res.on('close', () => clearInterval(iv));
  });
  globalThis.fetch = (url, init) => {
    const { signal, ...rest } = init; // signal を落とすラッパー
    return realFetch(url, rest);
  };
  const s = mod.createEventStream(srv.url);
  const log = [];
  s.on('message', () => log.push('m'));
  s.on('close', () => log.push('close'));
  await sleep(200);
  s.close();
  const before = log.length;
  await sleep(500);
  globalThis.fetch = realFetch;
  console.log(`${n} signal-dropping fetch: rs=${s.readyState} serverSawClose=${closed} openAtServer=${srv.open} msgsAfterClose=${log.length - before - (log.includes('close') ? 0 : 0)}`);
  await srv.close();
}
