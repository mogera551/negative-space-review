// E16c: E16 で onIdle が止まったとき、リスナーが pause した状態かどうかを表示し、resume で解決するかを見る版。
// E16: リスナーの中から add / cancel / pause / resume を乱数で呼ぶ。
// 約束: 各 id に done/failed がちょうど 1 回、onIdle が解決、同時送信数が concurrency 以下、
// pause 中に新しい送信が始まらない、add の戻り前にイベントが出ない。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

let seed = Number(process.argv[2] ?? 3);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

const s = await serve(async (req, res) => {
  await readBody(req);
  await sleep(Math.floor(rnd() * 5));
  res.statusCode = rnd() < 0.3 ? 500 : 200;
  res.end();
});

let problems = 0;
for (let round = 0; round < 40; round++) {
  const concurrency = 1 + Math.floor(rnd() * 3);
  const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency, retries: 1 }, { retryDelay: () => Math.floor(rnd() * 5) });
  const ids = [];
  const known = new Set();
  const terminal = new Map();
  let paused = false;
  let active = 0;
  let maxActive = 0;
  const activeIds = new Set();
  let addsLeft = 30;
  const add = () => {
    if (addsLeft-- <= 0) return;
    const id = q.add({ name: `x${round}-${addsLeft}`, data: new Uint8Array(Math.floor(rnd() * 150000)) });
    ids.push(id);
    known.add(id);
  };
  const randomOp = () => {
    const r = rnd();
    if (r < 0.25) add();
    else if (r < 0.35 && ids.length) q.cancel(ids[Math.floor(rnd() * ids.length)]);
    else if (r < 0.42) {
      q.pause();
      paused = true;
    } else if (r < 0.55) {
      paused = false;
      q.resume();
    }
  };
  q.on('progress', (e) => {
    if (!known.has(e.id)) {
      problems++;
      console.log('event before add returned', e.id);
    }
    if (e.sent === 0) {
      if (paused) {
        problems++;
        console.log('round', round, 'started while paused');
      }
      if (!activeIds.has(e.id)) {
        activeIds.add(e.id);
        maxActive = Math.max(maxActive, activeIds.size);
      }
    }
    if (rnd() < 0.05) randomOp();
  });
  const end = (kind) => (e) => {
    activeIds.delete(e.id);
    terminal.set(e.id, [...(terminal.get(e.id) ?? []), kind]);
    if (rnd() < 0.5) randomOp();
  };
  q.on('done', end('done'));
  q.on('failed', end('failed'));
  // 再送待ちに入ったものは activeIds から外したいが外から分からないので、maxActive は目安
  for (let i = 0; i < 10; i++) add();
  let guard = 0;
  while (true) {
    paused = false;
    q.resume();
    const timeout = sleep(15000).then(() => 'timeout');
    const r = await Promise.race([q.onIdle().then(() => 'idle'), sleep(3000).then(() => 'timeout')]);
    if (r === 'timeout') {
      problems++;
      console.log('round', round, 'onIdle timeout; listenerPaused=', paused);
      paused = false; q.resume();
      const r2 = await Promise.race([q.onIdle().then(() => 'idle'), sleep(5000).then(() => 'timeout')]);
      console.log('  resume 後の onIdle:', r2);
      break;
    }
    // onIdle 後にリスナーが pause したかもしれないので、残りがないことを確かめる
    if (++guard > 3) break;
    await sleep(5);
    if (ids.every((id) => terminal.has(id))) break;
  }
  for (const id of ids) {
    const t = terminal.get(id) ?? [];
    if (t.length !== 1) {
      problems++;
      console.log('round', round, 'id', id, t);
    }
  }
}
console.log('problems', problems);
await s.close();
