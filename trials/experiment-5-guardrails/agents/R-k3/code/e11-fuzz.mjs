// E11: 乱数で操作を混ぜて、次の約束が守られるかを確かめる。
//  - add したファイルには done か failed がちょうど 1 回
//  - サーバー側で同時に処理中の要求数が concurrency を超えない(取り消し直後の重なりは記録)
//  - onIdle が解決する
//  - pause 中に新しい送信(progress sent:0)が始まらない
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let seed = Number(process.argv[2] ?? 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

let inFlight = 0;
let maxInFlight = 0;
const s = await serve(async (req, res) => {
  inFlight++;
  maxInFlight = Math.max(maxInFlight, inFlight);
  let counted = true;
  const dec = () => {
    if (counted) {
      counted = false;
      inFlight--;
    }
  };
  res.on('close', dec);
  req.on('close', () => {});
  await readBody(req);
  const r = rnd();
  await sleep(Math.floor(rnd() * 15));
  if (r < 0.15) {
    req.socket.destroy();
    dec();
  } else if (r < 0.35) {
    res.statusCode = 503;
    res.end();
  } else if (r < 0.4) {
    res.statusCode = 404;
    res.end();
  } else {
    res.end('ok');
  }
});

const concurrency = 3;
let problems = 0;
for (let round = 0; round < 30; round++) {
  const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency, retries: 2 }, { retryDelay: () => Math.floor(rnd() * 10) });
  const terminal = new Map();
  let paused = false;
  let startedWhilePaused = 0;
  q.on('progress', (e) => {
    if (e.sent === 0 && paused) startedWhilePaused++;
  });
  q.on('done', (e) => terminal.set(e.id, [...(terminal.get(e.id) ?? []), 'done']));
  q.on('failed', (e) => terminal.set(e.id, [...(terminal.get(e.id) ?? []), 'failed']));
  const ids = [];
  for (let i = 0; i < 25; i++) {
    ids.push(q.add({ name: `r${round}-${i}`, data: new Uint8Array(Math.floor(rnd() * 200000)) }));
    if (rnd() < 0.3) await sleep(Math.floor(rnd() * 5));
    const r = rnd();
    if (r < 0.1) q.cancel(ids[Math.floor(rnd() * ids.length)]);
    else if (r < 0.15) {
      q.pause();
      paused = true;
    } else if (r < 0.25) {
      paused = false;
      q.resume();
    }
  }
  paused = false;
  q.resume();
  const to = setTimeout(() => {
    console.log('round', round, 'onIdle did not resolve within 20s');
    process.exit(1);
  }, 20000);
  await q.onIdle();
  clearTimeout(to);
  for (const id of ids) {
    const t = terminal.get(id) ?? [];
    if (t.length !== 1) {
      problems++;
      console.log('round', round, 'id', id, 'terminal', t);
    }
  }
  if (startedWhilePaused) {
    problems++;
    console.log('round', round, 'started while paused', startedWhilePaused);
  }
}
console.log('problems', problems, 'server maxInFlight', maxInFlight, '(concurrency', concurrency + ')');
await s.close();
