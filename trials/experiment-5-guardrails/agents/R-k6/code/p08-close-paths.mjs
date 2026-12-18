// close / signal の各経路: サーバー側で切断が見えるか、未処理の reject がないか、close が 1 回か
import { startServer, sse, record, createEventStream, sleep } from './lib.mjs';

const rejections = [];
process.on('unhandledRejection', (e) => rejections.push(String(e)));

let serverClosed = 0;
const server = await startServer((req, res) => {
  req.on('close', () => serverClosed++);
  sse(res);
  const t = setInterval(() => res.write('data: tick\n\n'), 5);
  res.on('close', () => clearInterval(t));
});

// 1. open リスナーで close()
{
  const s = createEventStream(server.url);
  const log = record(s);
  s.on('open', () => s.close());
  await sleep(100);
  console.log('close in open listener:', JSON.stringify(log.map((l) => l[0])), 'serverClosed=', serverClosed);
}
// 2. signal を作成直後・マイクロタスク前に中止
{
  const ac = new AbortController();
  const s = createEventStream(server.url, { signal: ac.signal });
  const log = record(s);
  ac.abort();
  await sleep(50);
  console.log('abort before microtask:', JSON.stringify(log.map((l) => l[0])), 'requests so far=', server.reqs.length);
}
// 3. fetch 待ちの間に signal 中止
{
  const ac = new AbortController();
  const s = createEventStream(server.url, { signal: ac.signal });
  const log = record(s);
  await sleep(0);
  await Promise.resolve();
  ac.abort();
  await sleep(50);
  console.log('abort during fetch:', JSON.stringify(log.map((l) => l[0])));
}
// 4. close リスナーの中で close() / error リスナーで close() (致命的エラー時)
{
  const sv = await startServer((_q, res) => res.writeHead(404).end());
  const s = createEventStream(sv.url);
  const log = record(s);
  s.on('error', () => s.close());
  s.on('close', () => s.close());
  await sleep(100);
  console.log('fatal + close in error/close listeners:', JSON.stringify(log.map((l) => l[0])));
  await sv.close();
}
await sleep(50);
console.log('serverClosed total=', serverClosed, 'unhandledRejections=', JSON.stringify(rejections));
await server.close();
const t0 = performance.now();
process.on('exit', () => console.log('process exit after', Math.round(performance.now() - t0), 'ms'));
