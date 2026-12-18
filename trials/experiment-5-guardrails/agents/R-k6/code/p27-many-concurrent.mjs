// 同じオリジンに 60 本同時に開けるか(接続プールで詰まらないか)
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.write('data: hi\n\n'); });
const streams = [];
let opened = 0;
for (let i = 0; i < 60; i++) {
  const s = createEventStream(server.url, { retryMs: 60_000 });
  s.on('message', () => opened++);
  streams.push(s);
}
await sleep(1000);
console.log('streams that got a message within 1s:', opened, '/ 60; requests at server:', server.reqs.length);
for (const s of streams) s.close();
await server.close();
