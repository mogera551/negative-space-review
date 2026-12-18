// C-12 の対照: reject しない async リスナーなら、プロセスは生き残る(t6 の C-12 と条件を 1 つだけ変える)。
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';
const s0 = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: a\n\n'); });
await new Promise((r) => s0.listen(0, '127.0.0.1', r));
const s = createEventStream(`http://127.0.0.1:${s0.address().port}/`);
s.on('message', async () => 1);
setTimeout(() => { console.log('C-12 対照(reject しない async リスナー): 500ms 生き残った'); s.close(); s0.closeAllConnections(); s0.close(); }, 500);
