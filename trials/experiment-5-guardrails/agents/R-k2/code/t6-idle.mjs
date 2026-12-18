// SPEC-28: 無通信の時間に上限を置かない、を確かめる。
// /body: ヘッダーを送った後、本文を何も送らない。/head: ヘッダーも送らない。
import { createEventStream, server, rec, sse } from './lib.mjs';

const t0 = Date.now();
const srv = await server((req, res) => {
  if (req.url === '/head') return; // 何も返さない
  sse(res);
  res.write(': hello\n\n');
});
const sBody = createEventStream(srv.url + 'body', { retryMs: 600000 });
const sHead = createEventStream(srv.url + 'head', { retryMs: 600000 });
for (const [name, s] of [['body', sBody], ['head', sHead]]) {
  s.on('open', () => console.log(((Date.now() - t0) / 1000).toFixed(1), name, 'open'));
  s.on('error', (e) => console.log(((Date.now() - t0) / 1000).toFixed(1), name, 'error', e.kind, e.message));
}
setTimeout(() => {
  console.log(((Date.now() - t0) / 1000).toFixed(1), 'done; states', sBody.readyState, sHead.readyState);
  sBody.close(); sHead.close(); srv.close();
  process.exit(0);
}, 330000);
