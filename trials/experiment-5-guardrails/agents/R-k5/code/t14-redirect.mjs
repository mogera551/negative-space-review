// リダイレクト先が http/https 以外のとき(SPEC-09 の scheme 検査はリダイレクト前の URL にしか効かない)。
import { serve, record, sleep, createEventStream } from './util.mjs';
const srv = await serve((req, res) => {
  res.writeHead(302, { location: 'data:text/event-stream,data%3A%20x%0A%0A' });
  res.end();
});
const s = createEventStream(`${srv.base}/`, { retryMs: 20 });
const log = record(s);
await sleep(200);
s.close();
await sleep(10);
console.log('server requests', srv.requests.length, 'events', log.length, log.slice(0, 2));
await srv.stop();
