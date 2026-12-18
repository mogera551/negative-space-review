// id に非 ASCII 文字が来たときの再接続
import { startServer, sse, record, createEventStream, sleep } from './lib.mjs';

const mode = process.argv[2] ?? 'cjk';
const id = mode === 'cjk' ? 'イベント1' : 'caf\u00e9';
process.on('unhandledRejection', (e) => {
  console.log('unhandledRejection:', e?.constructor?.name, e?.message);
});

const server = await startServer([
  (_q, res) => { sse(res); res.end(`id: ${id}\ndata: a\n\n`); },
  (_q, res) => { sse(res); res.write('data: b\n\n'); },
]);
const s = createEventStream(server.url, { retryMs: 20 });
const log = record(s);
await sleep(500);
console.log('log:', JSON.stringify(log));
console.log('readyState:', s.readyState, 'lastEventId:', JSON.stringify(s.lastEventId), 'requests:', server.reqs.length);
if (server.reqs[1]) {
  const raw = server.reqs[1].rawHeaders;
  const i = raw.findIndex((h) => h.toLowerCase() === 'last-event-id');
  const v = raw[i + 1];
  console.log('2nd request Last-Event-ID (latin1 decoded by node):', JSON.stringify(v), 'bytes:', Buffer.from(v, 'latin1').toString('hex'));
  console.log('UTF-8 bytes of id would be:', Buffer.from(id, 'utf8').toString('hex'));
}
s.close();
await server.close();
