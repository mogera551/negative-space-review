// サーバーが制御文字(U+0001, U+007F)入りの id を送ったあと、再接続がどうなるか。
import { serve, record, sleep, createEventStream } from './util.mjs';

for (const id of ['a\u0001b', 'a\u007fb', 'a\u0008b']) {
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? `id: ${id}\ndata: x\n\n` : 'data: later\n\n');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 20 });
  const log = record(s);
  await sleep(300);
  s.close();
  await sleep(20);
  console.log(JSON.stringify(id), 'server requests:', srv.requests.length);
  console.log(' log (first 6):', log.slice(0, 6));
  console.log(' log length:', log.length);
  await srv.stop();
}

// 利用者が headers で渡した Last-Event-ID に制御文字
{
  const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: x\n\n'); });
  const s = createEventStream(`${srv.base}/`, { retryMs: 20, headers: { 'last-event-id': 'a\u0001b' } });
  const log = record(s);
  await sleep(200);
  s.close();
  await sleep(20);
  console.log('user header id \\u0001: server requests:', srv.requests.length, 'log:', log.slice(0, 3), 'len', log.length);
  await srv.stop();
}
