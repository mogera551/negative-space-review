// E4: リスナーが例外を投げたとき/関数でないリスナーを登録したとき
import { serve, readBody, record } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const caught = [];
process.on('uncaughtException', (e) => caught.push(String(e && e.message)));

const s = await serve(async (req, res) => {
  await readBody(req);
  res.end('ok');
});
const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
const ev = record(queue);
queue.on('progress', () => {
  throw new Error('boom-progress');
});
queue.on('done', () => {
  throw new Error('boom-done');
});
if (process.argv[2] === 'nonfn') queue.on('done', 42);
const ids = ['a', 'b', 'c'].map((name) => queue.add({ name, data: new Uint8Array(10) }));
await queue.onIdle();
await new Promise((r) => setTimeout(r, 50));
console.log('terminal', ev.filter((e) => e.type !== 'progress').map((e) => e.type));
console.log('uncaught', caught.length, [...new Set(caught)]);
await s.close();
