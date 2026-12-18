// SPEC-32「送り出しも受け取りも 30 秒進まなければ時間切れ」: 受け取りが進んでいる(102 Processing / 103 を受け取り続けている)ときに時間切れになるか。
// idleTimeout を 300 ms に縮め、サーバーは本文を読み終えた後、100 ms ごとに 102 を送り、1 秒後に 200 を返す。
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHttpTransport } from '../target/src/transport.ts';

const t0 = Date.now();
const sentInfo: number[] = [];
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    const iv = setInterval(() => {
      res.writeProcessing();
      sentInfo.push(Date.now() - t0);
    }, 100);
    setTimeout(() => {
      clearInterval(iv);
      if (!res.destroyed) res.end('ok');
    }, 1000);
    res.on('close', () => clearInterval(iv));
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const transport = createHttpTransport({ idleTimeoutMs: 300, chunkSize: 65536 });
try {
  const r = await transport({
    url: new URL(`http://127.0.0.1:${port}/up/x`),
    body: new Uint8Array(10),
    headers: { 'content-type': 'application/octet-stream', 'content-length': '10' },
    signal: new AbortController().signal,
    onProgress: () => {},
  });
  console.log(`${Date.now() - t0}ms resolved ${r.status}`);
} catch (e) {
  console.log(`${Date.now() - t0}ms rejected ${(e as Error).name}: ${(e as Error).message}`);
}
console.log('サーバーが 102 を送った時刻(ms):', sentInfo.join(', '));
server.closeAllConnections();
server.close();
