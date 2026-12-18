// 五巡目。使い方: node exp-pass5.mjs <case>
//  Y054: 同じ name 2 項目・concurrency 2 で、静まった後の「送信中 + 再送待ち」は 1(PQ-21 の式では min(2,2)=2)(B-054, B-071)
//  X092: リスナーが例外を投げ、uncaughtException の受け手がないとき、待ち行列の処理は続くか(B-092)
import { makeQueue, httpServer, sleep } from './lib.mjs';
const base = new URL('../', import.meta.url);
const [c] = process.argv.slice(2);

if (c === 'Y054') {
  const m = await import(new URL('Y/dist/queue.js', base));
  const pending = [];
  const transport = (req) => new Promise((resolve) => pending.push({ url: req.url.href, resolve }));
  const q = m.createQueueWith({ endpoint: 'http://h/up', concurrency: 2 }, { ...m.defaultInternals(), transport });
  q.add({ name: 'same', data: new Uint8Array(1) });
  q.add({ name: 'same', data: new Uint8Array(1) });
  await sleep(20);
  console.log('Y: 終わっていない項目 2、concurrency 2、静まった後に始まっている試行の数 =', pending.length, pending.map((p) => p.url).join(' '));
}

if (c === 'X092') {
  const srv = await httpServer((req, res) => {
    req.resume();
    req.on('end', () => setTimeout(() => res.end(), 100));
  });
  const q = await makeQueue('X', { endpoint: srv.url, concurrency: 1 });
  let done = 0;
  q.on('done', () => {
    done++;
    if (done === 1) throw new Error('listener error');
  });
  for (let i = 0; i < 3; i++) q.add({ name: `f${i}`, data: new Uint8Array(1) });
  process.on('exit', (code) => console.log('X: exit code', code, '| done の数', done, '/ 3 | サーバーに届いた要求', srv.reqs.length));
  await q.onIdle();
  console.log('onIdle resolved');
  srv.close();
}
if (c !== 'X092') process.exit(0);
