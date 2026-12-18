// B-104 の子プロセス: 送信中にプロセスを終えると、そのファイルは失われる(保証しない)。
// 引数: 送信先のポート。最初の progress の後に process.exit(0) する。

import { createUploadQueue } from '../../src/index.js';

const port = Number(process.argv[2]);
const queue = createUploadQueue({ endpoint: `http://127.0.0.1:${port}`, concurrency: 1 });
queue.on('done', () => console.log(JSON.stringify({ event: 'done' })));
queue.on('failed', () => console.log(JSON.stringify({ event: 'failed' })));
queue.on('progress', () => {
  console.log(JSON.stringify({ event: 'exiting' }));
  process.exit(0);
});
queue.add({ name: 'lost', data: new Uint8Array(10) });
queue.add({ name: 'queued', data: new Uint8Array(10) });
