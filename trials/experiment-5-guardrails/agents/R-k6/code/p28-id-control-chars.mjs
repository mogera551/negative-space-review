// 制御文字を含む id(NUL/CR/LF 以外)で、再接続の Last-Event-ID がどうなるか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

for (const [label, ch] of [['\\x01', '\x01'], ['\\x08', '\x08'], ['\\x0b(VT)', '\x0b'], ['\\x0c(FF)', '\x0c'], ['\\x1f', '\x1f'], ['\\x7f(DEL)', '\x7f'], ['\\x85(NEL)', '\x85'], ['\\t inside', '\t']]) {
  const id = `a${ch}b`;
  const server = await startServer([
    (_q, res) => { sse(res); res.end(`id: ${id}\ndata: x\n\n`); },
    (_q, res) => { sse(res); res.write('data: y\n\n'); },
  ]);
  const s = createEventStream(server.url, { retryMs: 10 });
  const errs = [];
  s.on('error', (e) => errs.push(`${e.code}:${e.cause?.message ?? ''}${e.cause?.cause ? ' <- ' + e.cause.cause.message : ''}`));
  await sleep(200);
  const sent = server.reqs[1]?.rawHeaders;
  const i = sent ? sent.findIndex((h) => h.toLowerCase() === 'last-event-id') : -1;
  console.log(label.padEnd(10), 'lastEventId ok:', s.lastEventId === id, 'requests:', server.reqs.length,
    'sent:', i >= 0 ? Buffer.from(sent[i + 1], 'latin1').toString('hex') : '(none)', 'errors:', errs.length, errs.slice(1, 2));
  s.close();
  await server.close();
}
