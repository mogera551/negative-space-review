// ストリームの振る舞い: リダイレクト、Last-Event-ID のバイト、状態遷移、リスナーの中の close()
import { createEventStream, server, rawServer, rec, delay, sse } from './lib.mjs';

const show = (label, log) => console.log(label, JSON.stringify(log));

// 1. リダイレクト: 再接続は生成時の url へ
{
  const srv = await server((req, res, i) => {
    if (req.url === '/start') { res.writeHead(302, { location: '/real' }); res.end(); return; }
    sse(res); res.end(`id: r${i}\ndata: ${req.url}\n\n`);
  });
  const s = createEventStream(srv.url + 'start', { retryMs: 30 });
  const log = rec(s);
  await delay(200); s.close(); srv.close();
  console.log('redirect paths:', srv.requests.slice(0, 4).map((r) => r.url + ' LEI=' + r.headers['last-event-id']));
}

// 2. Last-Event-ID の生バイト(非 ASCII と前後の空白)
{
  const ids = ['あ', ' sp ', 'é', '\t', '  '];
  for (const id of ids) {
    const raw = await rawServer((sock, i) => {
      if (i === 0) sock.write(`HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-length: ${Buffer.byteLength(`id: ${id}\ndata: a\n\n`)}\r\n\r\nid: ${id}\ndata: a\n\n`);
      else sock.end('HTTP/1.1 204 No Content\r\n\r\n');
    });
    const s = createEventStream(raw.url, { retryMs: 20, headers: { 'Last-Event-ID': 'user' } });
    const log = rec(s);
    await delay(250); s.close(); raw.close();
    const second = raw.reqs[1];
    let lei = '(no 2nd request)';
    if (second) {
      const m = second.toString('latin1').split('\r\n').find((l) => /^last-event-id:/i.test(l));
      lei = m ? Buffer.from(m.slice(m.indexOf(':') + 1), 'latin1').toString('hex') : '(none)';
    }
    const msg = log.find((e) => e[0] === 'message');
    console.log('id', JSON.stringify(id), 'message.id=', JSON.stringify(msg?.[1].id), 'second LEI hex:', lei);
  }
}

// 3. 'message' のリスナーの中の close(): 同じチャンクの残りは配信しない
{
  const srv = await server((req, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\nretry: 5\n'); });
  const s = createEventStream(srv.url);
  const log = [];
  s.on('message', (ev) => { log.push(['m1', ev.data]); s.close(); });
  s.on('message', (ev) => log.push(['m2', ev.data]));
  s.on('close', () => log.push(['close', s.readyState]));
  s.on('error', (e) => log.push(['error', e.kind]));
  await delay(150); srv.close();
  show('close in message:', log);
}

// 4. 'error'(willRetry true)の中の close(): タイマーが止まる
{
  const srv = await server((req, res) => { sse(res); res.end('data: x\n\n'); });
  const s = createEventStream(srv.url, { retryMs: 10 });
  const log = rec(s);
  s.on('error', () => s.close());
  await delay(200); srv.close();
  console.log('close in error: requests', srv.requests.length, JSON.stringify(log.map((e) => e[0] + ':' + (e[2] ?? e[1]))));
}

// 5. ステータスの表
for (const status of [200, 201, 204, 205, 301, 304, 400, 404, 408, 429, 500, 503, 599]) {
  const srv = await server((req, res) => {
    if (status === 301) { res.writeHead(301); res.end(); return; } // Location なし
    res.writeHead(status, { 'content-type': 'text/event-stream' });
    res.end(status === 204 || status === 304 || status === 205 ? undefined : 'data: x\n\n');
  });
  const s = createEventStream(srv.url, { retryMs: 30 });
  const log = rec(s);
  await delay(100); s.close(); srv.close();
  const e = log.find((x) => x[0] === 'error');
  console.log('status', status, '->', e ? `${e[1].kind} ${e[1].status} willRetry=${e[1].willRetry} state=${e[2]}` : 'no error', 'seq:', log.map((x) => x[0]).slice(0, 5).join(','));
}

// 6. Content-Type の変種
for (const ct of ['text/event-stream', ' TEXT/Event-Stream ; charset=utf-8', 'text/event-stream\u00a0', 'text/event-stream, text/plain', 'text/event-streamx', '"text/event-stream"']) {
  const raw = await rawServer((sock) => {
    sock.end(Buffer.from(`HTTP/1.1 200 OK\r\ncontent-type: ${ct}\r\ncontent-length: 10\r\n\r\ndata: x\n\n\n`, 'latin1'));
  });
  const s = createEventStream(raw.url, { retryMs: 1000 });
  const log = rec(s);
  await delay(100); s.close(); raw.close();
  console.log('CT', JSON.stringify(ct), '->', log.map((x) => x[0] + (x[0] === 'error' ? ':' + x[1].kind : '')).join(','));
}
process.exit(0);
