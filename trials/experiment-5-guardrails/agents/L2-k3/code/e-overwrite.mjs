// P-15 / N-27: 同じ name の古い内容が再送で後から上書きするか
import { Q, createUploadQueueWith, server, log, bytes } from './lib.mjs';
const store = new Map();
let first = true;
const s = await server((req, res, body) => {
  if (first && body.toString() === 'old') { first = false; res.statusCode = 503; return res.end(); }
  store.set(req.url, body.toString()); res.end('ok');
});
const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 2 }, { retryDelay: () => 100 });
const order = [];
q.on('done', (e) => order.push(e.id === a ? 'old-done' : 'new-done'));
const a = q.add({ name: 'same.txt', data: Buffer.from('old') });
q.add({ name: 'same.txt', data: Buffer.from('new') });
await q.onIdle();
log('P-15/N-27', 'done order', order.join(','), 'server final content', store.get('/up/same.txt'));
await s.close();
process.exit(0);
