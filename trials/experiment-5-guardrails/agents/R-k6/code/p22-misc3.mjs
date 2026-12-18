// 3 巡目: (A) 待ち時間は error リスナーが終わってから計り始めるか (B) 利用者の Headers を書き換えないか
//         (C) async リスナーの reject の扱い
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

// (A) error リスナーが 150ms ふさぐ。retryMs 100 → 次のリクエストまで 250ms 以上か
{
  const server = await startServer((_q, res) => { sse(res); res.end(); });
  const s = createEventStream(server.url, { retryMs: 100 });
  let tErr = 0;
  s.on('error', () => { tErr = performance.now(); const end = tErr + 150; while (performance.now() < end) {} });
  while (server.reqs.length < 2) await sleep(5);
  console.log('(A) gap between requests:', Math.round(server.reqs[1].t - server.reqs[0].t), 'ms; from error-listener start to 2nd request:', Math.round(server.reqs[1].t - tErr), 'ms');
  s.close();
  await server.close();
}

// (B) 利用者の Headers オブジェクト
{
  const h = new Headers({ 'Last-Event-ID': 'abc', 'X-A': '1' });
  const s = createEventStream('http://127.0.0.1:1/', { headers: h, signal: AbortSignal.abort() });
  console.log('(B) user Headers after create:', JSON.stringify([...h]), 'stream.lastEventId:', s.lastEventId);
  const obj = { 'Last-Event-ID': 'abc' };
  createEventStream('http://127.0.0.1:1/', { headers: obj, signal: AbortSignal.abort() });
  console.log('(B) user object after create:', JSON.stringify(obj));
}

// (C) async リスナーが reject したとき
{
  const mode = process.argv[2] ?? 'handler';
  const caught = [];
  if (mode === 'handler') process.on('unhandledRejection', (e) => caught.push('unhandledRejection:' + e.message));
  process.on('exit', (code) => console.log('(C) exit code', code, JSON.stringify(caught)));
  const server = await startServer((_q, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\n'); });
  const s = createEventStream(server.url);
  const got = [];
  s.on('message', async (ev) => { await null; throw new Error('async boom ' + ev.data); });
  s.on('message', (ev) => got.push(ev.data));
  await sleep(150);
  console.log('(C) other listener got:', JSON.stringify(got), 'readyState:', s.readyState);
  s.close();
  await server.close();
}
