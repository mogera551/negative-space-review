// その他: 1 つの signal を多数のストリームで共有、Content-Type の重複、大きな data の速さ
import { createEventStream, rawServer, server, rec, delay, sse } from './lib.mjs';

const warnings = [];
process.on('warning', (w) => warnings.push(w.name + ': ' + w.message.slice(0, 100)));

// 1. 1 つの signal を 20 本で共有
{
  const srv = await server((req, res) => { sse(res); });
  const ac = new AbortController();
  const streams = [];
  for (let i = 0; i < 20; i++) streams.push(createEventStream(srv.url, { signal: ac.signal }));
  await delay(100);
  ac.abort();
  await delay(50);
  srv.close();
  console.log('shared signal: states', [...new Set(streams.map((s) => s.readyState))], 'warnings', warnings);
}

// 2. Content-Type が 2 行
{
  const raw = await rawServer((sock) => {
    sock.end('HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-type: text/event-stream\r\ncontent-length: 10\r\n\r\ndata: x\n\n\n');
  });
  const s = createEventStream(raw.url, { retryMs: 1000 });
  const log = rec(s);
  await delay(100); s.close(); raw.close();
  console.log('dup content-type:', log.map((x) => x[0] + (x[0] === 'error' ? ':' + x[1].kind + ':' + x[1].msg : '')).join(','));
}

// 3. 8 MB の 1 行を 16 KB ずつ送る
{
  const size = 8 * 1024 * 1024;
  const srv = await server(async (req, res) => {
    sse(res);
    res.write('data: ');
    const piece = 'x'.repeat(16 * 1024);
    for (let sent = 0; sent < size; sent += piece.length) {
      if (!res.write(piece)) await new Promise((r) => res.once('drain', r));
    }
    res.write('\n\n');
  });
  const s = createEventStream(srv.url);
  const t0 = Date.now();
  const len = await new Promise((resolve) => s.on('message', (ev) => resolve(ev.data.length)));
  console.log('8MB line: length', len, 'ms', Date.now() - t0);
  s.close(); srv.close();
}

// 4. 10 万個の小さなイベントを 1 チャンクで
{
  const body = 'data: a\n\n'.repeat(100000);
  const srv = await server((req, res) => { sse(res); res.write(body); });
  const s = createEventStream(srv.url);
  let n = 0;
  const t0 = Date.now();
  await new Promise((resolve) => s.on('message', () => { if (++n === 100000) resolve(); }));
  console.log('100k events ms', Date.now() - t0);
  s.close(); srv.close();
}
process.exit(0);
