// 依頼(brief.md)のコード片を、そのまま型検査にかける。
import { createUploadQueue } from '../../target/dist/index.js';

const endpoint: string = 'http://127.0.0.1:1';
const name: string = 'a';
const data: Uint8Array = new Uint8Array(1);
const concurrency: number | undefined = undefined;
const retries: number | undefined = undefined;

export async function main(): Promise<void> {
  const queue = createUploadQueue({ endpoint, concurrency, retries });
  const id = queue.add({ name, data });
  queue.cancel(id);
  queue.pause();
  queue.resume();
  queue.on('progress', (e: { id: string; sent: number; total: number }) => {});
  queue.on('done', (e: { id: string }) => {});
  queue.on('failed', (e: { id: string; error: Error }) => {});
  await queue.onIdle();
  // 型の誤りが検出されるか(下はエラーになるべき)
  // @ts-expect-error unknown event
  queue.on('finish', () => {});
  // @ts-expect-error wrong payload
  queue.on('done', (e: { id: number }) => {});
}
