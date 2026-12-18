// 切れ方ごとの error.code と、末尾の未完ブロックの retry / id の扱い
import { startServer, sse, record, createEventStream, sleep } from './lib.mjs';

async function run(label, handlers, opts = { retryMs: 30 }) {
  const server = await startServer(handlers);
  const s = createEventStream(server.url, opts);
  const log = record(s);
  await sleep(400);
  const gaps = server.reqs.slice(1).map((r, i) => Math.round(r.t - server.reqs[i].t));
  console.log(label);
  console.log('  log:', JSON.stringify(log.slice(0, 6)));
  console.log('  requests:', server.reqs.length, 'gaps(ms):', JSON.stringify(gaps.slice(0, 4)),
    'last-event-id of 2nd req:', server.reqs[1]?.headers['last-event-id']);
  s.close();
  await server.close();
}

// 1. chunked の途中でソケットを壊す
await run('socket destroyed mid-stream (chunked)', [
  (_q, res) => { sse(res); res.write('data: a\n\n'); setTimeout(() => res.socket.destroy(), 30); },
  (_q, res) => { sse(res); },
]);

// 2. Content-Length より短く切れる
await run('content-length body truncated', [
  (_q, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'content-length': '1000' });
    res.write('data: a\n\n');
    setTimeout(() => res.socket.destroy(), 30);
  },
  (_q, res) => { sse(res); },
]);

// 3. 末尾の未完ブロックに retry と id → retry は効くか? id は反映されないか?
await run('incomplete trailing block with retry+id', [
  (_q, res) => { sse(res); res.end('id: done1\ndata: a\n\nretry: 200\nid: partial\ndata: b'); },
  (_q, res) => { sse(res); res.end(); },
], { retryMs: 10 });
