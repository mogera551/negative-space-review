// 配送中に off() で外したリスナーが、その回のイベントを受け取るか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\n'); });
const s = createEventStream(server.url);
const log = [];
const l2 = (ev) => log.push(`L2 ${ev.data}`);
s.on('message', (ev) => { log.push(`L1 ${ev.data}`); s.off('message', l2); });
s.on('message', l2);
await sleep(150);
console.log(JSON.stringify(log));
s.close();
await server.close();
