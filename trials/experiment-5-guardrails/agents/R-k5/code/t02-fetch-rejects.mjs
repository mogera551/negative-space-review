// 生成時の検証は通るが、fetch が毎回 reject する入力。'network' として無限に再接続するか。
import { serve, record, sleep, createEventStream } from './util.mjs';

const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: x\n\n'); });
const port = new URL(srv.base).port;

const cases = [
  ['headers expect', `${srv.base}/`, { headers: { expect: '100-continue' } }],
  ['headers transfer-encoding', `${srv.base}/`, { headers: { 'transfer-encoding': 'chunked' } }],
  ['headers connection: upgrade', `${srv.base}/`, { headers: { connection: 'upgrade' } }],
  ['headers upgrade', `${srv.base}/`, { headers: { upgrade: 'websocket' } }],
  ['url with credentials', `http://u:p@127.0.0.1:${port}/`, {}],
  ['bad port 6000', `http://127.0.0.1:6000/`, {}],
];
for (const [name, url, opts] of cases) {
  const before = srv.requests.length;
  let s;
  try {
    s = createEventStream(url, { retryMs: 20, ...opts });
  } catch (e) {
    console.log(name, '=> sync throw', e.name, e.message);
    continue;
  }
  const log = record(s);
  await sleep(150);
  s.close();
  await sleep(10);
  console.log(name, '=> server got', srv.requests.length - before, 'requests; events', log.length, log.slice(0, 2));
}
await srv.stop();
