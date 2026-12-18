// W-33 / N-29 の対照: close() のあとプロセスが終わるまでの時間。
// mode: comp-open(部品, OPEN で close) / comp-creq(部品, C-REQ で close) / plain(素の fetch を abort) / comp-wait(部品, C-WAIT で close)
import http from 'node:http';
import { createEventStream } from '../target/dist/index.js';
const mode = process.argv[2];
const srv = http.createServer((q, r) => {
  if (q.url === '/eof') { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.end(); return; }
  if (q.url === '/hang') return;
  r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: a\n\n');
});
srv.on('connection', (s) => s.unref());
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
srv.unref();
const base = `http://127.0.0.1:${srv.address().port}`;
const t0 = Date.now();
process.on('exit', () => console.log(`${mode}: exit after ${Date.now() - t0} ms`));
if (mode === 'plain') {
  const ac = new AbortController();
  const res = await fetch(`${base}/`, { signal: ac.signal });
  const rd = res.body.getReader();
  await rd.read();
  ac.abort();
  rd.read().catch(() => {});
} else if (mode === 'comp-open') {
  const s = createEventStream(`${base}/`, { retryMs: 60000 });
  s.on('message', () => s.close());
} else if (mode === 'comp-creq') {
  const s = createEventStream(`${base}/hang`, { retryMs: 60000 });
  setTimeout(() => s.close(), 50);
} else if (mode === 'comp-wait') {
  const s = createEventStream(`${base}/eof`, { retryMs: 60000 });
  s.on('error', () => setTimeout(() => s.close(), 10));
}
