// 時間切れの判定は「1 区切り(chunkSize)を OS に渡し終えた」ときにしか時計を戻さない。
// 区切りより細かく本文が流れ続けていても、1 区切りを渡し切るのに idleTimeout より長くかかれば時間切れになる。
// 既定(64 KiB / 30 秒)を縮めた形: chunkSize 4 MiB、idleTimeout 300 ms、サーバーは 100 ms ごとに少しずつ読む。
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHttpTransport } from '../target/src/transport.ts';

let received = 0;
const receivedLog: string[] = [];
const t0 = Date.now();
const server = http.createServer((req, res) => {
  req.pause();
  const iv = setInterval(() => {
    const chunk = req.read(32 * 1024) as Buffer | null;
    if (chunk) received += chunk.length;
    receivedLog.push(`${Date.now() - t0}:${received}`);
  }, 50);
  req.on('end', () => {
    clearInterval(iv);
    res.end();
  });
  res.on('close', () => clearInterval(iv));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const transport = createHttpTransport({ idleTimeoutMs: 300, chunkSize: 4 * 1024 * 1024 });
const progress: string[] = [];
try {
  const r = await transport({
    url: new URL(`http://127.0.0.1:${port}/up/x`),
    body: new Uint8Array(16 * 1024 * 1024),
    headers: { 'content-type': 'application/octet-stream', 'content-length': String(16 * 1024 * 1024) },
    signal: new AbortController().signal,
    onProgress: (s) => progress.push(`${Date.now() - t0}:${s}`),
  });
  console.log('resolved', r.status);
} catch (e) {
  console.log(`${Date.now() - t0}ms rejected ${(e as Error).name}: ${(e as Error).message}`);
}
console.log('progress:', progress.join(' '));
console.log('server received (ms:bytes), last 8:', receivedLog.slice(-8).join(' '));
server.closeAllConnections();
server.close();
