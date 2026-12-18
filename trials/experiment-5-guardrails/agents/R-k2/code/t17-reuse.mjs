// 本文が正常に終わった後の再接続で、ソケットを再利用するか(サーバーの keepAliveTimeout は既定の 5 秒)
// 比べるため、素の fetch で本文を読み切った後に同じ URL をもう一度 fetch したときも見る
import http from 'node:http';
import { createEventStream, delay } from './lib.mjs';

const ports = [];
const srv = http.createServer((req, res) => {
  ports.push(req.socket.remotePort);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.end('data: x\n\n');
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;

// 素の fetch
for (let i = 0; i < 3; i++) { const r = await fetch(url); await r.text(); await delay(40); }
const plain = ports.splice(0);
console.log('plain fetch: requests', plain.length, 'distinct sockets', new Set(plain).size);

// 素の fetch + 読み切った後に abort
for (let i = 0; i < 3; i++) { const ac = new AbortController(); const r = await fetch(url, { signal: ac.signal }); await r.text(); ac.abort(); await delay(40); }
const aborted = ports.splice(0);
console.log('fetch + abort after body done: requests', aborted.length, 'distinct sockets', new Set(aborted).size);

// 部品
const s = createEventStream(url, { retryMs: 40 });
await delay(300);
s.close();
const comp = ports.splice(0);
console.log('component: requests', comp.length, 'distinct sockets', new Set(comp).size);
srv.closeAllConnections(); srv.close();
process.exit(0);
