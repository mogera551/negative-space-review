// 本文の途中の切断、gzip、同時接続数、'open' の中の close()
import zlib from 'node:zlib';
import { createEventStream, server, rawServer, rec, delay, sse } from './lib.mjs';

// 1. chunked の途中でソケットを壊す。最後のイベントは空行なし
{
  const raw = await rawServer((sock, i) => {
    sock.write('HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ntransfer-encoding: chunked\r\n\r\n');
    const body = i === 0 ? 'id: 1\ndata: a\n\nid: 2\ndata: b\n' : 'data: c\n\n';
    sock.write(body.length.toString(16) + '\r\n' + body + '\r\n');
    setTimeout(() => sock.destroy(), 30);
  });
  const s = createEventStream(raw.url, { retryMs: 20 });
  const log = rec(s);
  await delay(150); s.close(); raw.close();
  const lei = raw.reqs[1]?.toString('latin1').split('\r\n').find((l) => /^last-event-id/i.test(l));
  console.log('cut:', JSON.stringify(log.slice(0, 5).map((e) => e[0] === 'error' ? 'error:' + e[1].kind + ':' + e[1].cause : e[0] === 'message' ? 'msg:' + e[1].data + '/' + e[1].id : e[0])), 'reconnect LEI:', lei);
}

// 2. gzip の本文
{
  const srv = await server((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' });
    res.end(zlib.gzipSync('data: zipped\n\n'));
  });
  const s = createEventStream(srv.url, { retryMs: 5000 });
  const log = rec(s);
  await delay(100); s.close(); srv.close();
  console.log('gzip:', JSON.stringify(log.map((e) => e[0] === 'message' ? e[1].data : e[0])), 'accept-encoding sent:', srv.requests[0].headers['accept-encoding'], 'accept:', srv.requests[0].headers.accept, 'cache-control:', srv.requests[0].headers['cache-control']);
}

// 3. 同時接続数(retry 0 で回す)
{
  let active = 0, max = 0;
  const srv = await server((req, res, i) => {
    active++; max = Math.max(max, active);
    res.on('close', () => active--);
    sse(res);
    res.end(i === 0 ? 'retry: 0\ndata: x\n\n' : 'data: y\n\n');
  });
  const s = createEventStream(srv.url);
  await delay(300); s.close(); srv.close();
  console.log('retry 0: requests in 300ms', srv.requests.length, 'max concurrent', max);
}

// 4. 'open' の中の close()。読み取りは始まらない
{
  const srv = await server((req, res) => { sse(res); res.write('data: x\n\n'); });
  const s = createEventStream(srv.url);
  const log = rec(s);
  s.on('open', () => s.close());
  await delay(100); srv.close();
  console.log('close in open:', JSON.stringify(log.map((e) => e[0])));
}

// 5. 'open' の二つ目のリスナーは close() の後に呼ばれない
{
  const srv = await server((req, res) => { sse(res); res.write('data: x\n\n'); });
  const s = createEventStream(srv.url);
  const calls = [];
  s.on('open', () => { calls.push('o1'); s.close(); });
  s.on('open', () => calls.push('o2'));
  s.on('close', () => calls.push('close'));
  await delay(100); srv.close();
  console.log('open listeners:', calls);
}

// 6. URL を後から書き換える / headers を後から書き換える
{
  const srv = await server((req, res) => { sse(res); res.end('data: x\n\n'); });
  const u = new URL(srv.url + 'orig');
  const h = new Headers({ 'x-a': '1' });
  const s = createEventStream(u, { headers: h, retryMs: 20 });
  u.pathname = '/changed'; h.set('x-a', '2');
  await delay(100); s.close(); srv.close();
  console.log('copies:', srv.requests.map((r) => r.url + ' ' + r.headers['x-a']).slice(0, 3));
}
process.exit(0);
