// 実サーバーで応答の扱いを確かめる
import zlib from 'node:zlib';
import { server, sse, rec, short, sleep, out, createEventStream } from './h.mjs';
const ONLY = process.argv[2]?.split(',');

async function run(id, handler, opts = {}, wait = 300, note = '', more = {}) {
  const extra = opts.extra ?? more.extra;
  if (ONLY && !ONLY.includes(id)) return;
  const srv = await server(handler);
  const s = createEventStream(opts.url?.(srv) ?? srv.url, { retryMs: 50, ...opts.o });
  const log = rec(s);
  await sleep(wait);
  out(id, note, 'reqs', srv.reqs.length, short(log).replace(/x{30,}/g, 'x…').slice(0, 200), extra ? extra(srv, log) : '');
  s.close(); await srv.close();
  return { srv, log };
}

// F-14/F-15/F-48: 201、206、204、304、Location のない 302
for (const code of [201, 206, 204, 304, 302]) {
  await run('F-14/F-15/F-48', (req, res) => { res.writeHead(code, { 'content-type': 'text/event-stream' }); res.end(); }, {}, 200, String(code));
}
// P-09: 401
await run('P-09', (req, res) => { res.writeHead(401); res.end(); }, {}, 200);
// P-07/N-03: 503 + Retry-After: 10 → 間隔は retryMs(50)
await run('P-07', (req, res, i) => { if (i < 2) { res.writeHead(503, { 'retry-after': '10' }); res.end(); } else sse(res, '', false); }, {}, 400, '', {
  extra: (srv) => 'gaps(ms)=' + srv.reqs.slice(1).map((r, i) => r.at - srv.reqs[i].at).join(','),
});
// P-08: 429 が続く: 間隔は伸びない
await run('P-08', (req, res) => { res.writeHead(429); res.end(); }, {}, 450, '', {
  extra: (srv) => 'gaps(ms)=' + srv.reqs.slice(1).map((r, i) => r.at - srv.reqs[i].at).join(','),
});
// F-40/P-13: 500 と 200 text/html の終わらない本文を cancel するか(サーバー側の res の close)
for (const [code, ct] of [[500, 'text/plain'], [200, 'text/html']]) {
  let closedAt = []; let ticks = 0;
  const srv = await server((req, res) => {
    res.writeHead(code, { 'content-type': ct });
    const iv = setInterval(() => { ticks++; res.write('x'.repeat(1000)); }, 5);
    res.on('close', () => { clearInterval(iv); closedAt.push(Date.now()); });
  });
  const s = createEventStream(srv.url, { retryMs: 100000 });
  const log = rec(s);
  await sleep(200);
  out('F-40/P-13', code, ct, short(log), 'server saw res close', closedAt.length, 'of', srv.reqs.length);
  s.close(); await srv.close();
}
// N-14/W-15: 500 と終わらない本文、retryMs 0。同時の接続は 1 本か
for (const r of [0, 50]) {
  const srv = await server((req, res) => {
    res.writeHead(500, { 'content-type': 'text/plain' });
    const iv = setInterval(() => res.write('y'), 1);
    res.on('close', () => clearInterval(iv));
  });
  const s = createEventStream(srv.url, { retryMs: r });
  await sleep(300);
  out('N-14', 'retryMs', r, 'reqs', srv.reqs.length, 'max concurrent at server', srv.maxActive());
  s.close(); await srv.close();
}
// F-27: 長さ 0 の本文
await run('F-27', (req, res, i) => (i === 0 ? sse(res, '') : sse(res, '', false)), {}, 200);
// F-08: 再接続ごとの open
await run('F-08', (req, res, i) => (i < 2 ? sse(res, `data: ${i}\n\n`) : sse(res, '', false)), {}, 300);
// F-18: gzip(正しい)と壊れた gzip
await run('F-18', (req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' }); res.end(zlib.gzipSync('data: gz\n\n')); }, { o: { retryMs: 100000 } }, 200, 'valid gzip');
await run('F-18', (req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' }); res.end(Buffer.from('data: not gzip\n\n')); }, { o: { retryMs: 100000 } }, 200, 'broken gzip');
// S-32/S-33/S-34/F-17: Content-Type のいろいろ
for (const ct of ['', ['text/event-stream', 'text/plain'], 'text/event-stream; charset=utf-16', 'Text/Event-Stream ; foo="a;b"', 'text/event-stream,text/plain']) {
  await run('S-32/S-33/S-34/F-17', (req, res) => { res.setHeader('content-type', ct); res.writeHead(200); res.end('data: é\n\n'); }, { o: { retryMs: 100000 } }, 150, JSON.stringify(ct));
}
// W-19: リダイレクトのループ
await run('W-19', (req, res) => { res.writeHead(302, { location: '/' }); res.end(); }, {}, 400, 'redirect loop');
// P-01: 接続の拒否
{
  const srv = await server(() => {}); const url = srv.url; await srv.close();
  const s = createEventStream(url, { retryMs: 50 }); const log = rec(s); await sleep(300);
  out('P-01', short(log).slice(0, 150), 'gaps', log.slice(1).map((e, i) => e.t - log[i].t).join(',')); s.close();
}
// P-11: ヘッダーの途中で切れる
await run('P-11', (req, res, i) => { if (i === 0) { res.socket.write('HTTP/1.1 200 OK\r\ncontent-ty'); res.socket.destroy(); } else sse(res, 'data: ok\n\n', false); }, {}, 200);
// P-15/W-07: 本文の途中で切れる
await run('P-15', (req, res, i) => { if (i === 0) { sse(res, 'data: a\n\n', false); setTimeout(() => res.socket.destroy(), 20); } else sse(res, 'data: b\n\n', false); }, {}, 250);
// P-10: マルチバイト文字の途中で切れ、次は空の復号状態から
await run('P-10', (req, res, i) => {
  if (i === 0) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(Buffer.concat([Buffer.from('data: '), Buffer.from('あ').subarray(0, 2)])); }
  else sse(res, 'data: b\n\n', false);
}, {}, 200);
// P-04/V-08: 空行の前で切れたイベントの id は使わない
await run('P-04/V-08', (req, res, i) => (i === 0 ? sse(res, 'id: 1\ndata: a\n\nid: 2\ndata: b\n') : sse(res, '', false)), {}, 200, '', {
  extra: (srv) => 'LEI on reconnect=' + srv.reqs[1]?.headers['last-event-id'],
});
// N-15: 閉じられていないイベントの retry は取り消されるか / W-24: 同じチャンクの retry と終わり
for (const body of ['data: a\n\nretry: 400\n', 'retry: 400\ndata: a\n\n']) {
  await run('N-15/W-24', (req, res, i) => (i === 0 ? sse(res, body) : sse(res, '', false)), {}, 600, JSON.stringify(body), {
    extra: (srv) => 'gap(ms)=' + (srv.reqs[1] ? srv.reqs[1].at - srv.reqs[0].at : 'no reconnect'),
  });
}
// P-14/S-44: 長い id で 431
await run('P-14', (req, res, i) => (i === 0 ? sse(res, `id: ${'x'.repeat(20000)}\ndata: a\n\n`) : sse(res, '', false)), {}, 300);
process.exit(0);
