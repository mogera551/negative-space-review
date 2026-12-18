// B-036 B-072(Z): message リスナーで close() した後、同じチャンクの id で lastEventId が進むか
import { load, startServer, sse, sleep } from './common.mjs';
const Z = await load('Z');
const srv = await startServer((req, res) => {
  sse(res);
  res.write('id: 1\ndata: a\n\nid: 2\ndata: b\n\nid: 3\n\n');
});
const s = Z.createEventStream(srv.url);
const got = [];
s.on('message', (m) => {
  got.push(m.data);
  s.close();
  got.push(`after close lastEventId=${s.lastEventId}`);
});
await sleep(300);
console.log('delivered:', JSON.stringify(got), 'final lastEventId:', s.lastEventId, 'readyState', s.readyState);
await srv.close();
