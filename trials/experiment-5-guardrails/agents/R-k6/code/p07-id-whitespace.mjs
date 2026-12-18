// 前後に空白のある id を Last-Event-ID として送ったときの値 / headers の Last-Event-ID 初期値
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer([
  (_q, res) => { sse(res); res.end('id:  spaced\t\ndata: a\n\n'); },
  (_q, res) => { sse(res); res.write('data: b\n\n'); },
]);
const s = createEventStream(server.url, { retryMs: 10 });
await sleep(200);
console.log('stream.lastEventId =', JSON.stringify(s.lastEventId));
console.log('2nd request Last-Event-ID =', JSON.stringify(server.reqs[1]?.headers['last-event-id']));
s.close();

// options.headers の Last-Event-ID に前後空白
const s2 = createEventStream(server.url, { retryMs: 10, headers: { 'Last-Event-ID': '  abc  ' } });
console.log('initial lastEventId from headers =', JSON.stringify(s2.lastEventId));
s2.close();
await server.close();
