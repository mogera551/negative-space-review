// リクエストヘッダーの境界: Cache-Control の上書き、Last-Event-ID が 2 つ、undefined の値、Accept の大文字小文字
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.end('data: x\n\n'); });

async function run(label, headers) {
  const before = server.reqs.length;
  let s;
  try { s = createEventStream(server.url, { retryMs: 10_000, headers }); }
  catch (e) { console.log(label, '-> sync throw', e.constructor.name, e.message); return; }
  await sleep(80);
  const h = server.reqs[before]?.headers ?? {};
  console.log(label, '-> lastEventId=', JSON.stringify(s.lastEventId), 'sent:', JSON.stringify({
    accept: h['accept'], 'cache-control': h['cache-control'], 'last-event-id': h['last-event-id'], 'x-a': h['x-a'],
  }));
  s.close();
}

await run('Cache-Control override', { 'Cache-Control': 'no-cache' });
await run('Accept upper-case override', { ACCEPT: 'text/event-stream; q=1' });
await run('Last-Event-ID twice (array)', [['Last-Event-ID', 'a'], ['last-event-id', 'b']]);
await run('JS undefined value', { 'X-A': undefined });
await run('Last-Event-ID empty', { 'Last-Event-ID': '' });
await run('Last-Event-ID non-latin1', { 'Last-Event-ID': '日本' });
await server.close();
