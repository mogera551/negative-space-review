// 三巡目: 状態行は正しく(404)、ヘッダー行だけが壊れている応答。対照はヘッダーが正しい 404。
import { server, queue, record, withTimeout } from './h.mjs';
const c = process.argv[2];
const head = c === 'bad' ? 'HTTP/1.1 404 NF\r\nBad Header Line\r\nContent-Length: 0\r\n\r\n' : 'HTTP/1.1 404 NF\r\nX-Good: 1\r\nContent-Length: 0\r\n\r\n';
const srv = await server((req) => { req.resume(); req.on('end', () => req.socket.end(head)); });
const q = queue({ endpoint: srv.url, retries: 1 }, { idle: 300 });
const ev = record(q);
q.add({ name: 'a', data: new Uint8Array(1) });
const r = await withTimeout(q.onIdle(), 3000);
console.log(c, JSON.stringify({ onIdle: r, requests: srv.log.length, events: ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2], e[4] ?? e[3]]) }));
srv.close();
process.exit();
