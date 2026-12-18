// 本物のサーバーで、送信中の大きな本文を cancel したときの振る舞い(SPEC-40, SPEC-41)
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

const log: string[] = [];
const t0 = Date.now();
const server = http.createServer((req, res) => {
  let bytes = 0;
  log.push(`${Date.now() - t0}ms server open ${req.url}`);
  req.on('data', (c: Buffer) => {
    bytes += c.length;
  });
  req.on('end', () => {
    log.push(`${Date.now() - t0}ms server end ${req.url} bytes=${bytes}`);
    res.end();
  });
  res.on('close', () => log.push(`${Date.now() - t0}ms server close ${req.url} finished=${res.writableFinished} bytes=${bytes}`));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up`, concurrency: 1 });
const events: string[] = [];
q.on('progress', (e) => events.push(`p:${e.id.slice(0, 4)}:${e.sent}`));
q.on('done', (e) => events.push(`done:${e.id.slice(0, 4)}`));
q.on('failed', (e) => events.push(`failed:${e.id.slice(0, 4)}`));
const big = q.add({ name: 'big', data: new Uint8Array(256 * 1024 * 1024) });
q.add({ name: 'small', data: new Uint8Array(10) });
await new Promise((r) => setTimeout(r, 30));
q.cancel(big);
log.push(`${Date.now() - t0}ms cancel big`);
await q.onIdle();
log.push(`${Date.now() - t0}ms idle`);
await new Promise((r) => setTimeout(r, 100));
console.log(log.join('\n'));
const bigEvents = events.filter((e) => e.includes(big.slice(0, 4)));
console.log('big events:', bigEvents.length, 'last:', bigEvents.at(-1), '; all events after cancel are for small:', events.slice(-3).join(' '));
server.close();
