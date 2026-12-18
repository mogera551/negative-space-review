// P-01 の失敗を再現: サーバーが要求の接続をすぐ壊し続けるとき、到着数が retries + 1 になるか
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createQueueWith } from '../target/src/queue.ts';
import { createHttpTransport } from '../target/src/transport.ts';

const arrivals = new Map<string, number>();
const server = http.createServer((req) => {
  arrivals.set(req.url ?? '', (arrivals.get(req.url ?? '') ?? 0) + 1);
  req.socket.destroy();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const tally = new Map<string, number>();
for (let run = 0; run < 200; run++) {
  const retries = run % 3;
  const errors: string[] = [];
  const q = createQueueWith(
    { endpoint: `http://127.0.0.1:${port}/up`, retries },
    {
      transport: createHttpTransport({ idleTimeoutMs: 2000, chunkSize: 65536 }),
      timers: { setTimeout: (cb, ms) => setTimeout(cb, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout) },
      retryDelayMs: () => 1,
      newId: () => crypto.randomUUID(),
      reportListenerError: () => {},
    },
  );
  q.on('failed', (e) => errors.push(`${e.error.name}:${(e.error as NodeJS.ErrnoException).code ?? ''}:${e.error.message}`));
  q.on('done', () => errors.push('DONE'));
  const name = `r${run}`;
  q.add({ name, data: new Uint8Array(10) });
  await q.onIdle();
  await new Promise((r) => setTimeout(r, 30));
  const got = arrivals.get(`/up/${name}`) ?? 0;
  const key = `retries=${retries} arrivals=${got} result=${errors.join(',')}`;
  tally.set(key, (tally.get(key) ?? 0) + 1);
}
for (const [k, v] of tally) console.log(v, k);
server.close();
