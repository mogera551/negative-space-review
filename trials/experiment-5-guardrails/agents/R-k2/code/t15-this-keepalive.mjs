// (1) リスナーの this。(2) keep-alive の再利用と、サーバーの keepAliveTimeout が再接続間隔より短いとき
import http from 'node:http';
import { createEventStream, server, rec, delay, sse } from './lib.mjs';

// (1)
{
  const srv = await server((req, res) => { sse(res); res.write('data: 1\n\n'); });
  const s = createEventStream(srv.url);
  const seen = [];
  s.on('open', function () { seen.push('open this=' + (this === s ? 'stream' : String(this))); });
  s.on('message', function () { seen.push('message this=' + (this === s ? 'stream' : String(this))); });
  await delay(100); s.close(); srv.close();
  console.log('this:', seen);
}

// (2) 応答を正常に終え(keep-alive)、サーバーは 60ms で空きソケットを閉じる。再接続は 60ms 前後
for (const retryMs of [40, 60, 80, 200]) {
  const reqs = [];
  const srv = http.createServer((req, res) => {
    reqs.push({ socketPort: req.socket.remotePort });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: x\n\n');
  });
  srv.keepAliveTimeout = 60;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const s = createEventStream(`http://127.0.0.1:${srv.address().port}/`, { retryMs });
  const log = rec(s);
  await delay(retryMs * 8 + 200);
  s.close(); srv.closeAllConnections(); srv.close();
  const kinds = log.filter((e) => e[0] === 'error').map((e) => e[1].kind + (e[1].kind === 'network' ? '(' + e[1].cause + ')' : ''));
  const counts = {};
  for (const k of kinds) counts[k] = (counts[k] ?? 0) + 1;
  console.log('retryMs', retryMs, 'requests', reqs.length, 'distinct sockets', new Set(reqs.map((r) => r.socketPort)).size, 'errors', JSON.stringify(counts));
}
process.exit(0);
