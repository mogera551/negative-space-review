// B-55a/B-55b/B-55c: リスナーの例外の投げ直しは uncaughtException になるので、子プロセスで確かめる。
// 使い方: node listener-errors.js <sync|reject|then-throws|plain>
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createEventStream } from '../../src/index.js';

const mode = process.argv[2];
const uncaught: string[] = [];
process.on('uncaughtException', (error) => {
  uncaught.push(error instanceof Error ? error.message : String(error));
});

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write('data: 1\n\n');
  setTimeout(() => res.write('data: 2\n\n'), 50);
});
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as AddressInfo;
  const stream = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 10 });
  const received: string[] = [];

  stream.on('message', (ev) => {
    switch (mode) {
      case 'sync':
        throw new Error(`boom ${ev.data}`);
      case 'reject':
        return Promise.reject(new Error(`rejected ${ev.data}`)) as unknown as void;
      case 'then-throws':
        return {
          get then(): never {
            throw new Error(`then getter ${ev.data}`);
          },
        } as unknown as void;
      case 'plain':
        return 42 as unknown as void;
      default:
        throw new Error(`unknown mode: ${String(mode)}`);
    }
  });
  if (mode === 'plain') {
    stream.on('message', () => ({ then: 'not a function' }) as unknown as void);
    stream.on('message', () => Promise.resolve('ok') as unknown as void);
    stream.on('message', () => null as unknown as void);
    stream.on('message', () => (() => 'a function value') as unknown as void);
  }
  stream.on('message', (ev) => {
    received.push(ev.data);
    if (received.length === 2) {
      setTimeout(() => {
        const state = stream.readyState;
        stream.close();
        server.closeAllConnections();
        server.close();
        console.log(JSON.stringify({ received, uncaught, state }));
      }, 50);
    }
  });
});
