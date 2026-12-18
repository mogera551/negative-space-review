// B-85 の子プロセス: リスナーが返した Promise の reject は扱わず、unhandledRejection になること。

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../../src/index.js';

const unhandled: string[] = [];
process.on('unhandledRejection', (reason) => {
  unhandled.push(reason instanceof Error ? reason.message : String(reason));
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
  const queue = createUploadQueue({ endpoint: `http://127.0.0.1:${port}` });
  let done = 0;
  queue.on('done', async () => {
    done += 1;
    throw new Error('listener rejected');
  });
  queue.add({ name: 'a', data: new Uint8Array([1]) });
  await queue.onIdle();
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log(JSON.stringify({ unhandled, done, idle: true }));
  server.closeAllConnections();
  server.close();
});
