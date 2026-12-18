// (1) 利用者が UTF-8 を latin1 にした値を headers で渡すと、二重に符号化されるか
// (2) 改行のない巨大な行で、メモリがどれだけ増えるか
import { serve, sleep, createEventStream } from './util.mjs';

{
  const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(); });
  const latin1OfUtf8 = Buffer.from('日本', 'utf8').toString('latin1');
  const s = createEventStream(`${srv.base}/`, { retryMs: 100000, headers: { 'last-event-id': latin1OfUtf8 } });
  while (srv.requests.length < 1) await sleep(5);
  s.close();
  const wire = Buffer.from(srv.requests[0].headers['last-event-id'], 'latin1');
  console.log('expected bytes', Buffer.from('日本').toString('hex'), '| wire bytes', wire.toString('hex'));
  await srv.stop();
}

{
  const MB = 1024 * 1024;
  const chunk = 'x'.repeat(MB);
  const srv = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ');
    let sent = 0;
    const pump = () => {
      while (sent < 200) { sent++; if (!res.write(chunk)) { res.once('drain', pump); return; } }
    };
    pump();
  });
  global.gc?.();
  const before = process.memoryUsage().rss;
  const s = createEventStream(`${srv.base}/`, { retryMs: 100000 });
  await sleep(4000);
  const after = process.memoryUsage().rss;
  console.log('after 200 MB line without newline: rss grew by', Math.round((after - before) / MB), 'MB; readyState', s.readyState);
  s.close();
  await srv.stop();
}
