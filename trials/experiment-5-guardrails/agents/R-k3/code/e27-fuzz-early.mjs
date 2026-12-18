// E27: 本文の途中で応答する(2xx / 413 / 503)サーバーを混ぜた乱数検査。
// 放置される要求(F-1)があっても、各 id の done / failed がちょうど 1 回か、onIdle が解決するか、
// 後から余計な progress / done / failed が出ないかを見る。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let seed = Number(process.argv[2] ?? 5);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

const s = await serve(async (req, res) => {
  const r = rnd();
  if (r < 0.15) {
    req.pause();
    res.statusCode = 200;
    res.end();
  } else if (r < 0.3) {
    req.pause();
    res.statusCode = 413;
    res.end();
  } else if (r < 0.45) {
    req.pause();
    res.statusCode = 503;
    res.end();
  } else {
    await readBody(req);
    res.statusCode = rnd() < 0.2 ? 500 : 200;
    res.end();
  }
});

let problems = 0;
for (let round = 0; round < 15; round++) {
  const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 2, retries: 2 }, { retryDelay: () => 1 });
  const terminal = new Map();
  const after = [];
  q.on('progress', (e) => {
    if (terminal.has(e.id)) after.push(`progress after end ${e.id}`);
  });
  const end = (k) => (e) => {
    if (terminal.has(e.id)) after.push(`${k} after end ${e.id}`);
    terminal.set(e.id, [...(terminal.get(e.id) ?? []), k]);
  };
  q.on('done', end('done'));
  q.on('failed', end('failed'));
  const ids = [];
  for (let i = 0; i < 12; i++) {
    ids.push(q.add({ name: `e${round}-${i}`, data: new Uint8Array(1 + Math.floor(rnd() * 4 * 1024 * 1024)) }));
    if (rnd() < 0.2) q.cancel(ids[Math.floor(rnd() * ids.length)]);
  }
  const r = await Promise.race([q.onIdle().then(() => 'idle'), sleep(20000).then(() => 'timeout')]);
  if (r !== 'idle') {
    problems++;
    console.log('round', round, 'onIdle timeout');
  }
  await sleep(100);
  for (const id of ids) {
    const t = terminal.get(id) ?? [];
    if (t.length !== 1) {
      problems++;
      console.log('round', round, id, t);
    }
  }
  if (after.length) {
    problems += after.length;
    console.log('round', round, after.slice(0, 3));
  }
}
console.log('problems', problems, 'server open conns (放置された接続)', s.openConns());
await s.close();
