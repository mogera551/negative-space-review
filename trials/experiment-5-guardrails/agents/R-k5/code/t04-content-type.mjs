// Content-Type の判定と、ステータスの扱い。
import http from 'node:http';
import { record, sleep, createEventStream } from './util.mjs';

async function tryResponse(name, write) {
  let n = 0;
  const server = http.createServer((req, res) => { n++; write(res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const s = createEventStream(`${base}/`, { retryMs: 30 });
  const log = record(s);
  await sleep(120);
  s.close();
  await sleep(10);
  // 同じ応答を fetch で受け取ったときの Content-Type の見え方
  const r = await fetch(`${base}/`);
  const ct = r.headers.get('content-type');
  await r.body?.cancel();
  console.log(name, '| fetch sees content-type =', JSON.stringify(ct), '| requests', n - 1, '| log', log.slice(0, 3));
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
}

await tryResponse('duplicate CT headers', (res) => {
  res.setHeader('content-type', ['text/event-stream', 'text/event-stream']);
  res.writeHead(200);
  res.end('data: x\n\n');
});
await tryResponse('CT list html,event-stream', (res) => {
  res.writeHead(200, { 'content-type': 'text/html, text/event-stream' });
  res.end('data: x\n\n');
});
await tryResponse('CT upper+params', (res) => {
  res.writeHead(200, { 'content-type': 'Text/Event-Stream ; charset=latin1' });
  res.end('data: \u00e9\n\n');
});
await tryResponse('CT with tab', (res) => {
  res.writeHead(200, { 'content-type': '\ttext/event-stream\t' });
  res.end('data: x\n\n');
});
await tryResponse('status 201', (res) => {
  res.writeHead(201, { 'content-type': 'text/event-stream' });
  res.end('data: x\n\n');
});
await tryResponse('status 500 with SSE body', (res) => {
  res.writeHead(500, { 'content-type': 'text/event-stream' });
  res.end('retry: 100000\ndata: x\n\n');
});
