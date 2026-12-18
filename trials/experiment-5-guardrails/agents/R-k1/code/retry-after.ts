// 429 / 503 に Retry-After: 5 が付いていても、送り直しの間隔は SPEC-33 の固定の待ち時間になるかを見る
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

const t0 = Date.now();
const times: number[] = [];
const server = http.createServer((req, res) => {
  times.push(Date.now() - t0);
  req.resume();
  req.on('end', () => {
    if (times.length < 3) {
      res.writeHead(429, { 'retry-after': '5' }).end();
    } else {
      res.end();
    }
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up` });
q.on('done', () => console.log('done'));
q.add({ name: 'f', data: new Uint8Array(1) });
await q.onIdle();
console.log('到着の時刻(ms):', times.join(', '), '(Retry-After: 5 秒を付けて 429 を 2 回返した)');
server.close();
