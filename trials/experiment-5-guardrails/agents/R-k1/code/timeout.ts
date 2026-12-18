// 本物の送り手の時間切れ(SPEC-32)と、error の message に入る URL を見る
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createQueueWith } from '../target/src/queue.ts';
import { createHttpTransport } from '../target/src/transport.ts';

const mode = process.argv[2] ?? 'noresponse';
let attempts = 0;
const server = http.createServer((req, res) => {
  attempts++;
  if (mode === 'noresponse') {
    req.resume(); // 本文は読むが応答しない
  } else if (mode === 'noread') {
    req.pause(); // 本文を読まない
  } else if (mode === '401') {
    req.resume();
    req.on('end', () => res.writeHead(401).end());
  } else if (mode === 'slowheaders') {
    // 状態行の後、本文を 1 バイトも送らずに止まる
    req.resume();
    req.on('end', () => {
      res.writeHead(200);
      res.flushHeaders();
    });
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const q = createQueueWith(
  { endpoint: `http://user:s3cret@127.0.0.1:${port}/up`, retries: 1 },
  {
    transport: createHttpTransport({ idleTimeoutMs: 300, chunkSize: 65536 }),
    timers: { setTimeout: (cb, ms) => setTimeout(cb, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout) },
    retryDelayMs: () => 10,
    newId: () => crypto.randomUUID(),
    reportListenerError: () => {},
  },
);
const t0 = Date.now();
q.on('done', () => console.log(`${Date.now() - t0}ms done`));
q.on('failed', (e) => console.log(`${Date.now() - t0}ms failed name=${e.error.name} message=${e.error.message}`));
q.add({ name: 'f', data: new Uint8Array(mode === 'noread' ? 20 * 1024 * 1024 : 10) });
await q.onIdle();
console.log(`${Date.now() - t0}ms idle; attempts=${attempts}`);
server.closeAllConnections();
server.close();
