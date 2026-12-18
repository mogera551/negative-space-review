// F-03 / F-06 / F-22 / F-23 / F-19 / F-17 / S-51 / F-20 / P-01: 生成時の検証を通るが fetch が必ず失敗する入力など。
// 600 ms の間に何回 error を配信し、何回要求がサーバーに届いたかを数える(retryMs 50)。
import http from 'node:http';
import { createEventStream, startServer, sse, sleep } from './lib.mjs';

const other = await startServer((req, res) => { sse(res); res.end(`data: ${JSON.stringify(req.headers)}\n\n`); });
const srv = await startServer((req, res) => {
  if (req.url === '/ok') { sse(res); res.write('data: ok\n\n'); }
  else if (req.url === '/loop') { res.writeHead(302, { location: '/loop' }); res.end(); }
  else if (req.url === '/todata') { res.writeHead(302, { location: 'data:text/event-stream,data:%20x%0A%0A' }); res.end(); }
  else if (req.url === '/302noloc') { res.writeHead(302); res.end(); }
  else if (req.url === '/201') { res.writeHead(201, { 'content-type': 'text/event-stream' }); res.end(); }
  else if (req.url === '/600') { res.writeHead(600, { 'content-type': 'text/event-stream' }); res.end(); }
  else if (req.url === '/cross') { res.writeHead(302, { location: `${other.base.replace('127.0.0.1', 'localhost')}/x` }); res.end(); }
  else { res.writeHead(404); res.end(); }
});

async function run(label, url, options = {}) {
  let s;
  try { s = createEventStream(url, { retryMs: 50, ...options }); }
  catch (e) { console.log(label, '生成時に例外:', e.name, e.message); return; }
  const kinds = []; let opens = 0; let firstCause = '';
  s.on('open', () => opens++);
  s.on('error', (e) => { kinds.push(e.kind + (e.status ? ':' + e.status : '')); if (!firstCause) firstCause = String(e.cause?.cause?.message ?? e.cause?.message ?? ''); });
  const before = srv.count;
  await sleep(600);
  const state = s.readyState;
  s.close();
  await sleep(20);
  console.log(label, `state=${state} opens=${opens} errors=${kinds.length} [${[...new Set(kinds)]}] 届いた要求=${srv.count - before} cause=${firstCause.slice(0, 70)}`);
}

const u = new URL(srv.base);
await run('対照 /ok              ', `${srv.base}/ok`);
await run('F-03 資格情報入り URL  ', `http://user:pass@${u.host}/ok`);
await run('F-06 transfer-encoding', `${srv.base}/ok`, { headers: { 'transfer-encoding': 'chunked' } });
await run('F-06 connection:upgrade', `${srv.base}/ok`, { headers: { connection: 'upgrade' } });
await run('F-06 expect           ', `${srv.base}/ok`, { headers: { expect: '100-continue' } });
await run('F-06 keep-alive       ', `${srv.base}/ok`, { headers: { 'keep-alive': 'timeout=5' } });
await run('F-06 upgrade          ', `${srv.base}/ok`, { headers: { upgrade: 'websocket' } });
await run('F-06 content-length:5 ', `${srv.base}/ok`, { headers: { 'content-length': '5' } });
await run('F-06 host(別名)       ', `${srv.base}/ok`, { headers: { host: 'example.invalid' } });
await run('F-22 リダイレクトの輪 ', `${srv.base}/loop`);
await run('F-23 data: へ転送     ', `${srv.base}/todata`);
await run('F-19 Location なし 302', `${srv.base}/302noloc`);
await run('F-17 201              ', `${srv.base}/201`);
await run('S-51 600              ', `${srv.base}/600`);
// P-01: 接続拒否(閉じたポート)
const dead = await startServer(() => {}); const deadBase = dead.base; await dead.close();
await run('P-01 接続拒否         ', `${deadBase}/ok`);

// F-20: 別オリジンへの転送で Authorization と Last-Event-ID は送られるか
{
  const s = createEventStream(`${srv.base}/cross`, { headers: { authorization: 'Bearer t', 'last-event-id': 'L1', 'x-custom': 'c' } });
  const got = await new Promise((r) => s.on('message', (m) => r(JSON.parse(m.data))));
  s.close();
  console.log('F-20 別オリジンで届いたヘッダー:', JSON.stringify({ authorization: got.authorization, 'last-event-id': got['last-event-id'], 'x-custom': got['x-custom'], accept: got.accept, 'cache-control': got['cache-control'], pragma: got.pragma, 'accept-encoding': got['accept-encoding'] }));
}
await srv.close(); await other.close();
