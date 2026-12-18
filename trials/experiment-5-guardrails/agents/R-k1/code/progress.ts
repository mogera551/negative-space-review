// 本物のサーバーで、progress の列、要求の形(method・パス・ヘッダー・本文)を見る
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

const seen: Array<{ method: string; url: string; headers: http.IncomingHttpHeaders; body: Buffer }> = [];
const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => {
    seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks) });
    res.end('ok');
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/base/`, concurrency: 1 });
const events: string[] = [];
q.on('progress', (e) => events.push(`progress ${e.id.slice(0, 4)} ${e.sent}/${e.total}`));
q.on('done', (e) => events.push(`done ${e.id.slice(0, 4)}`));
q.on('failed', (e) => events.push(`failed ${e.id.slice(0, 4)} ${e.error.message}`));

const big = new Uint8Array(200_000);
for (let i = 0; i < big.length; i++) big[i] = i & 0xff;
q.add({ name: 'dir/a b?c#d%e', data: big });
q.add({ name: 'empty', data: new Uint8Array(0) });
q.add({ name: "x!'()*~日本", data: Buffer.from('hello') });
big.fill(0); // add の後の書き換え(SPEC-45)
await q.onIdle();
console.log(events.join('\n'));
for (const s of seen) {
  console.log(s.method, s.url, JSON.stringify(s.headers), 'bodyLen', s.body.length, 'firstBytes', [...s.body.subarray(0, 4)].join(','));
}
server.close();
