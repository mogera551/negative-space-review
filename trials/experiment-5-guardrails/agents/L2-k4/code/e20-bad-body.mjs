// P-15 / B-52 の周辺: 2xx・5xx のヘッダの後、本文が壊れている・途中で切れる。未処理の例外にならず、結果は状態コードで決まるか。
import { createUploadQueueWith, tcpServer, record, race, fastDeps } from './lib.mjs';
let uncaught = 0;
process.on('uncaughtException', (e) => { uncaught++; console.log('UNCAUGHT', e.name, e.message); });
const cases = {
  '200-bad-chunk': 'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\nZZZ\r\n',
  '200-short-close': 'HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nab',
  '503-bad-chunk': 'HTTP/1.1 503 X\r\nTransfer-Encoding: chunked\r\n\r\nZZZ\r\n',
  '200-dup-cl': 'HTTP/1.1 200 OK\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\nab',
};
for (const [name, payload] of Object.entries(cases)) {
  const srv = await tcpServer((s) => { s.on('error', () => {}); s.once('data', () => setTimeout(() => { s.write(payload); if (name.includes('close')) setTimeout(() => s.end(), 20); }, 20)); });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 1 }, fastDeps({ timeoutMs: 500 }));
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(4) });
  const r = await race(q.onIdle(), 3000);
  console.log(name.padEnd(16), r, 'attempts', srv.count, JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2], e[4]])));
  await srv.close();
}
console.log('uncaught total', uncaught);
process.exit(0);
