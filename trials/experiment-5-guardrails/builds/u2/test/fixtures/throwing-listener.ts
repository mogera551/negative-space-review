// B-85 / PQ-20 の子プロセス: 既定の設定では、リスナーの例外は後で非同期に投げ直される。
import { createUploadQueue } from '../../src/index.ts';

const queue = createUploadQueue({ endpoint: 'http://127.0.0.1:1/up', retries: 0 });
queue.on('progress', () => {
  throw new Error('listener boom from fixture');
});
queue.on('progress', () => {
  console.log('second listener called');
});
queue.add({ name: 'a', data: new Uint8Array(1) });
