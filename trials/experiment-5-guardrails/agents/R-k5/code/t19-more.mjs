// 三巡目の追加確認。
import { serve, record, sleep, createEventStream } from './util.mjs';

// (1) 同じ URL オブジェクトを生成後に書き換えても、要求先は変わらないか(SPEC-35)
{
  const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(); });
  const u = new URL(`${srv.base}/a`);
  const s = createEventStream(u, { retryMs: 10 });
  u.pathname = '/changed';
  while (srv.requests.length < 2) await sleep(5);
  s.close();
  console.log('(1) paths after mutating URL object:', srv.requests.slice(0, 2).map((r) => r.url));
  await srv.stop();
}

// (2) 利用者の headers に Last-Event-ID が 2 つあるとき(配列形式)
{
  const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: x\n\n'); });
  const s = createEventStream(`${srv.base}/`, { headers: [['Last-Event-ID', 'a'], ['Last-Event-ID', 'b']] });
  const id = await new Promise((r) => s.on('message', (m) => r(m.id)));
  s.close();
  console.log('(2) duplicated user Last-Event-ID -> sent', JSON.stringify(srv.requests[0].headers['last-event-id']), 'message.id', JSON.stringify(id));
  await srv.stop();
}

// (3) 本文が途中で切れた(Content-Length より短い)とき kind は何か
{
  const srv = await serve((req, res, n) => {
    if (n > 1) { res.writeHead(204); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/event-stream', 'content-length': '100' });
    res.write('data: a\n\n');
    setTimeout(() => res.socket.end(), 20);
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 10 });
  const log = record(s);
  await sleep(300);
  s.close();
  console.log('(3) truncated body:', log);
  await srv.stop();
}

// (4) gzip で圧縮した本文(Content-Encoding)
{
  const { createGzip } = await import('node:zlib');
  const srv = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' });
    const gz = createGzip();
    gz.pipe(res);
    gz.write('data: zipped\n\n');
    gz.flush();
  });
  const s = createEventStream(`${srv.base}/`);
  const got = await Promise.race([new Promise((r) => s.on('message', (m) => r(m.data))), sleep(2000).then(() => 'timeout')]);
  s.close();
  console.log('(4) gzip streaming message:', got);
  await srv.stop();
}
