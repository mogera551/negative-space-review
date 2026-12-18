// B-84 の子プロセス: 既定の報告口では、リスナーの例外が uncaughtException になること。
// 最後の行に JSON で結果を出す。

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../../src/index.js';

const uncaught: string[] = [];
process.on('uncaughtException', (error) => {
  uncaught.push(error instanceof Error ? error.message : String(error));
});

const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    res.writeHead(200);
    res.end();
  });
});
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address() as AddressInfo;
  const queue = createUploadQueue({ endpoint: `http://127.0.0.1:${port}`, concurrency: 1 });
  let done = 0;
  queue.on('done', () => {
    throw new Error('listener boom');
  });
  queue.on('done', () => {
    done += 1;
  });
  queue.add({ name: 'a', data: new Uint8Array([1]) });
  queue.add({ name: 'b', data: new Uint8Array([2]) });
  await queue.onIdle();
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log(JSON.stringify({ uncaught, done, idle: true }));
  server.closeAllConnections();
  server.close();
});
