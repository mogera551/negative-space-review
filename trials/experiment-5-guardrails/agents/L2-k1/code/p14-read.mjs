// 三巡目: 残った「読んだだけ」の行のうち、動かせるもの。
import { server, queue, record, withTimeout, sleep, createQueueWith, defaultInternals } from './h.mjs';
const R = {};
{ // F-25: 'a' と 'A'、NFC と NFD は別の name として同時に送るか
  const srv = await server((req, res) => { req.resume(); req.on('end', () => setTimeout(() => res.end(), 200)); });
  const q = queue({ endpoint: srv.url, concurrency: 4 });
  q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'A', data: new Uint8Array(1) });
  q.add({ name: 'é'.normalize('NFC'), data: new Uint8Array(1) });
  q.add({ name: 'é'.normalize('NFD'), data: new Uint8Array(1) });
  await sleep(100);
  R['F-25 同時に届いた要求'] = srv.log.map((r) => r.url);
  await q.onIdle(); srv.close();
}
{ // F-32 / V-12: 64 KiB ごとの progress がすべて配られるか、done の後に progress が出ないか
  const srv = await server((req, res) => { req.pause(); res.writeHead(200); res.flushHeaders(); setTimeout(() => req.resume(), 300); req.on('end', () => res.end()); });
  const q = queue({ endpoint: srv.url }, { idle: 2000 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(8 * 1024 * 1024) });
  await q.onIdle();
  await sleep(800);
  const iDone = ev.findIndex((e) => e[0] === 'done');
  R['F-32/V-12 progress の数・done の後の progress'] = { progress: ev.filter((e) => e[0] === 'progress').length, afterDone: ev.slice(iDone + 1).length, serverReceived: srv.log[0].bytes };
  srv.close();
}
{ // F-43: 503 の後に接続を切る → failed の error は最後(切断)だけ
  const srv = await server((req, res, i) => { req.resume(); req.on('end', () => (i === 0 ? res.writeHead(503).end() : req.socket.destroy())); });
  const q = queue({ endpoint: srv.url, retries: 1 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  R['F-43 failed の error'] = ev.filter((e) => e[0] === 'failed').map((e) => `${e[2]}: ${e[3]} cause=${e[4]}`);
  srv.close();
}
{ // F-48: 先に add した項目が後に終わる
  const srv = await server((req, res) => { req.resume(); req.on('end', () => setTimeout(() => res.end(), req.url === '/a' ? 200 : 10)); });
  const q = queue({ endpoint: srv.url });
  const order = [];
  q.on('done', (e) => order.push(e.id === ida ? 'a' : 'b'));
  const ida = q.add({ name: 'a', data: new Uint8Array(1) });
  q.add({ name: 'b', data: new Uint8Array(1) });
  await q.onIdle();
  R['F-48 done の順'] = order;
  srv.close();
}
{ // S-39: 非常に長い name(10 万文字)
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.end()); });
  const q = queue({ endpoint: srv.url, retries: 0 });
  const ev = record(q);
  let id;
  try { id = q.add({ name: 'x'.repeat(100000), data: new Uint8Array(1) }); } catch (e) { id = `THREW ${e.name}`; }
  await q.onIdle();
  R['S-39 長い name'] = { add: typeof id === 'string' && !id.startsWith('THREW') ? 'accepted' : id, result: ev.filter((e) => e[0] !== 'progress').map((e) => `${e[0]} ${e[3] ?? ''}`.slice(0, 80)) };
  srv.close();
}
{ // S-56: newId が重なったら、待ち行列を変えずに例外か
  let n = 0; const started = [];
  const q = createQueueWith({ endpoint: 'http://h' }, { ...defaultInternals(), newId: () => 'dup', transport: (r) => (started.push(r.url.pathname), new Promise(() => {})) });
  q.add({ name: 'a', data: new Uint8Array(1) });
  let err;
  try { q.add({ name: 'b', data: new Uint8Array(1) }); } catch (e) { err = `${e.name}: ${e.message}`; }
  R['S-56 id の重なり'] = { err, started };
}
{ // N-10: concurrency 20 で同時に開くソケットの数
  const srv = await server((req, res) => { req.resume(); req.on('end', () => setTimeout(() => res.end(), 200)); });
  const q = queue({ endpoint: srv.url, concurrency: 20 });
  for (let i = 0; i < 40; i++) q.add({ name: `n${i}`, data: new Uint8Array(1) });
  await q.onIdle();
  R['N-10 同時に開いた数'] = srv.maxOpen;
  srv.close();
}
{ // F-13: HTTP_PROXY を設定しても直接つなぐか(プロキシ先は閉じたポート)
  process.env.HTTP_PROXY = 'http://127.0.0.1:9';
  process.env.http_proxy = 'http://127.0.0.1:9';
  const srv = await server((req, res) => { req.resume(); req.on('end', () => res.end()); });
  const q = queue({ endpoint: srv.url });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  R['F-13 HTTP_PROXY を設定したとき'] = { serverGot: srv.log.length, ev: ev.filter((e) => e[0] !== 'progress').map((e) => e[0]) };
  srv.close();
}
console.log(JSON.stringify(R, null, 1));
process.exit();
