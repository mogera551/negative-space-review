// 到達不能の分岐(assert)が実際に働くことを、fetch を差し替えて子プロセスで確かめる。
// 使い方: node invariant.js <null-body|non-uint8>
import { createEventStream } from '../../src/index.js';

const mode = process.argv[2];

process.on('unhandledRejection', (reason) => {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  console.log(JSON.stringify({ name: error.name, message: error.message }));
  process.exit(0);
});

const headers = { 'content-type': 'text/event-stream' };
switch (mode) {
  case 'null-body':
    // B-18: 本物の fetch では起きない「body が null の 200」
    globalThis.fetch = async () => new Response(null, { status: 200, headers });
    break;
  case 'non-uint8':
    // B-26: 本物の fetch では起きない「Uint8Array でないチャンク」
    globalThis.fetch = async () => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue('not bytes');
        },
      });
      return new Response(body as unknown as ReadableStream<Uint8Array>, { status: 200, headers });
    };
    break;
  default:
    throw new Error(`unknown mode: ${String(mode)}`);
}

const stream = createEventStream('http://stub.invalid/', { retryMs: 10 });
setTimeout(() => {
  stream.close();
  console.log(JSON.stringify({ name: 'none', message: 'no invariant error' }));
}, 2000);
