// 追加の確かめ。使い方: node exp-more.mjs <case>
import { makeQueue, httpServer, record, idleOr, sleep } from './lib.mjs';
const base = new URL('../', import.meta.url);
const [c] = process.argv.slice(2);

if (c === 'Y109') {
  // 偽の送り手で 2 つの試行を同じマイクロタスク区間で決着させ、a の done のリスナーの中で b を取り消す
  const m = await import(new URL('Y/dist/queue.js', base));
  const resolvers = [];
  const transport = () => new Promise((resolve) => resolvers.push(resolve));
  const q = m.createQueueWith({ endpoint: 'http://h/up' }, { ...m.defaultInternals(), transport });
  const log = [];
  let b;
  q.on('done', (e) => {
    log.push('done:' + (e.id === b ? 'b' : 'a'));
    if (e.id !== b) {
      q.cancel(b);
      log.push('cancel(b) returned');
    }
  });
  q.add({ name: 'a', data: new Uint8Array(1) });
  b = q.add({ name: 'b', data: new Uint8Array(1) });
  await sleep(10);
  for (const r of resolvers) r({ status: 200, statusText: 'OK' });
  await idleOr(q, 1000);
  console.log('Y B-109:', log.join(' → '));
}

if (c === 'Y107') {
  const srv = await httpServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.statusCode = 503;
      res.end();
    });
  });
  for (const P of ['X', 'Y', 'Z']) {
    const q = await makeQueue(P, { endpoint: srv.url, retries: 2 });
    const ev = [];
    q.on('progress', (e) => ev.push(`{${e.sent},${e.total}}`));
    q.on('failed', () => ev.push('failed'));
    q.add({ name: 'z', data: new Uint8Array(0) });
    await idleOr(q, 3000);
    console.log(P, '0 バイト・3 回試行:', ev.join(' '));
  }
  srv.close();
}

if (c === 'Z073') {
  // 同じ name を 2 回 add。1 本目は 500 で再送待ちに入り、その間に 2 本目が成功。最後に 1 本目の再送が成功してサーバーに残る中身は?
  let stored = null;
  let n = 0;
  const srv = await httpServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      n++;
      if (n === 1) {
        res.statusCode = 500;
      } else {
        stored = Buffer.concat(chunks).toString();
      }
      res.end();
    });
  });
  const q = await makeQueue('Z', { endpoint: srv.url, concurrency: 1 }, { retryDelay: 100 });
  const log = [];
  const a = q.add({ name: 'f', data: Buffer.from('old') });
  const b = q.add({ name: 'f', data: Buffer.from('new') });
  q.on('done', (e) => log.push('done:' + (e.id === a ? 'old' : 'new')));
  await idleOr(q, 3000);
  console.log('Z 同名 2 回:', log.join(' '), '| サーバーに残った中身:', stored);
  srv.close();
}
process.exit(0);
