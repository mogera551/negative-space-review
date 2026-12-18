// サーバーが本文を読み終える前に状態行を返し、本文はゆっくり読み続ける場合。
// 送信の枠(concurrency)、1 項目 1 要求(SPEC-22d)、onIdle 解決時の開いた要求(INV-05)を見る。
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

const status = Number(process.argv[2] ?? '200');
let open = 0;
let maxOpen = 0;
const openByPath = new Map<string, number>();
let maxSamePath = 0;
let serverBytes = 0;
const log: string[] = [];
const t0 = Date.now();
const server = http.createServer((req, res) => {
  open++;
  maxOpen = Math.max(maxOpen, open);
  const p = req.url ?? '';
  openByPath.set(p, (openByPath.get(p) ?? 0) + 1);
  maxSamePath = Math.max(maxSamePath, openByPath.get(p) ?? 0);
  log.push(`${Date.now() - t0}ms open ${p} (open=${open})`);
  // 状態行とヘッダーを先に返す
  res.writeHead(status, { 'content-type': 'text/plain' });
  res.flushHeaders();
  // 本文はゆっくり読む: 100 ms ごとに 64 KiB ほど
  req.pause();
  req.on('data', (c: Buffer) => {
    serverBytes += c.length;
  });
  const iv = setInterval(() => {
    req.resume();
    setTimeout(() => req.pause(), 5);
  }, 100);
  req.on('end', () => {
    clearInterval(iv);
    res.end('bye');
  });
  res.on('close', () => {
    clearInterval(iv);
    open--;
    openByPath.set(p, (openByPath.get(p) ?? 1) - 1);
    log.push(`${Date.now() - t0}ms close ${p} (open=${open})`);
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up`, concurrency: 1, retries: 2 });
q.on('done', (e) => log.push(`${Date.now() - t0}ms done ${e.id.slice(0, 4)}`));
q.on('progress', (e) => log.push(`${Date.now() - t0}ms progress ${e.id.slice(0, 4)} ${e.sent}/${e.total} (server received so far: ${serverBytes})`));
q.on('failed', (e) => log.push(`${Date.now() - t0}ms failed ${e.id.slice(0, 4)} ${e.error.message}`));
const count = Number(process.argv[3] ?? '3');
const mib = Number(process.argv[4] ?? '4');
const sameName = process.argv[5] === 'same'; // 同じ name の項目を並べる(SPEC-44, PQ-12)
for (let i = 0; i < count; i++) q.add({ name: sameName ? 'same' : `f${i}`, data: new Uint8Array(mib * 1024 * 1024) });
await q.onIdle();
log.push(`${Date.now() - t0}ms onIdle resolved; server open requests now = ${open}`);
const openAtIdle = open;
await new Promise((r) => setTimeout(r, 1500));
server.closeAllConnections();
server.close();
console.log(log.slice(0, 30).join('\n'));
console.log(`concurrency=1 maxOpen=${maxOpen} maxSamePathOpen=${maxSamePath} openAtIdle=${openAtIdle}`);
