// Content-Type が 2 つ付いた応答 / 引数の中にカンマ / 空白だけ違う値
import http from 'node:http';
import { createEventStream, sleep } from './lib.mjs';

const variants = [
  ['two headers (same)', ['text/event-stream', 'text/event-stream']],
  ['two headers (html, sse)', ['text/html', 'text/event-stream']],
  ['quoted param with comma', 'text/event-stream; foo="a,b"'],
  ['tab before semicolon', 'text/event-stream\t; charset=utf-8'],
];
for (const [label, value] of variants) {
  const server = http.createServer((_q, res) => {
    res.setHeader('content-type', value);
    res.writeHead(200);
    res.flushHeaders();
    res.write('data: ok\n\n');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const raw = [];
  const s = createEventStream(`http://127.0.0.1:${server.address().port}/`, { retryMs: 10_000 });
  s.on('open', () => raw.push('open'));
  s.on('message', () => raw.push('message'));
  s.on('error', (e) => raw.push(`error ${e.code} ${e.message.split(' from ')[0]}`));
  await sleep(100);
  console.log(label.padEnd(26), JSON.stringify(raw));
  s.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
}
