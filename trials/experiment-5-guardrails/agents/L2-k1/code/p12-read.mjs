// 二巡目: 「読んだだけ」の行のうち、すぐ動かせるもの。
import { server, queue, record, withTimeout, createQueueWith, defaultInternals } from './h.mjs';
const R = {};
{ // F-06: 429 + Retry-After: 2 → 次の試行までの間隔
  const srv = await server((req, res, i) => { req.resume(); req.on('end', () => (i === 0 ? res.writeHead(429, { 'retry-after': '2' }).end() : res.end())); });
  const d = defaultInternals();
  const q = createQueueWith({ endpoint: srv.url }, d); // 既定の待ち時間(250 ms)
  q.add({ name: 'a', data: new Uint8Array(1) });
  await withTimeout(q.onIdle(), 5000);
  R['F-06 Retry-After: 2 の後の間隔 ms'] = srv.log[1].t - srv.log[0].t;
  srv.close();
}
{ // F-08: 2xx の本文にエラーが書いてある
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.end('{"error":"disk full"}')); });
  const q = queue({ endpoint: srv.url });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  R['F-08 2xx の本文にエラー'] = ev.filter((e) => e[0] !== 'progress');
  srv.close();
}
{ // F-27 / F-28 / F-31 / C-15 / C-03 / C-04
  const errs = [];
  let resolvers = [];
  const q = createQueueWith({ endpoint: 'http://h' }, { ...defaultInternals(), transport: () => new Promise((r) => resolvers.push(r)), reportListenerError: (e) => errs.push(e) });
  let thisValue = 'unset';
  q.on('done', function () { thisValue = this; });
  q.on('done', () => { throw 'str'; });
  q.on('done', () => { throw new Error('second'); });
  const id = q.add({ name: 'a', data: new Uint8Array(1) });
  R['F-27 cancel の戻り値(知らない id)'] = String(q.cancel('nope'));
  R['F-28 pause/resume の戻り値'] = `${String(q.pause())}/${String(q.resume())}`;
  const p1 = q.onIdle(), p2 = q.onIdle();
  R['F-31 onIdle 2 回で同じ Promise か'] = p1 === p2;
  resolvers[0]({ status: 200, statusText: '' });
  await p1;
  R['C-15 リスナーの this'] = String(thisValue);
  R['C-03/C-04 投げ直しに渡った値'] = errs.map((e) => (e instanceof Error ? `Error(${e.message})` : JSON.stringify(e)));
}
console.log(JSON.stringify(R, null, 1));
process.exit();
