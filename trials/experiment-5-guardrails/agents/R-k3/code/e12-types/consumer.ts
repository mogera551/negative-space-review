// E12: 利用者側から型が使えるか(dist/index.d.ts)。brief のとおりに書いて型検査を通るか。
import { createUploadQueue, UploadHttpError, type UploadQueue } from '../../target/dist/index.js';

const queue: UploadQueue = createUploadQueue({ endpoint: 'http://h/up', concurrency: 2, retries: 3 });
const id: string = queue.add({ name: 'a', data: new Uint8Array(1) });
const ok: boolean = queue.cancel(id);
queue.pause();
queue.resume();
queue.on('progress', (e: { id: string; sent: number; total: number }) => {});
queue.on('done', (e: { id: string }) => {});
queue.on('failed', (e: { id: string; error: Error }) => {
  if (e.error instanceof UploadHttpError) console.log(e.error.status);
});
queue.add({ name: 'b', data: Buffer.from('x') });
await queue.onIdle();

// exactOptionalPropertyTypes の利用者が undefined を明示的に渡す場合
const maybe: number | undefined = undefined;
createUploadQueue({ endpoint: 'http://h/up', concurrency: maybe });
console.log(ok);
