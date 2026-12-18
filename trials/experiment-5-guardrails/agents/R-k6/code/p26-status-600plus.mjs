// 600 以上のステータス(Node の http は 999 まで送れる)と、101 の扱い
import { startServer, createEventStream } from './lib.mjs';

const server = await startServer((req, res) => {
  const status = Number(req.url.slice(1));
  res.writeHead(status, { 'content-type': 'text/event-stream' });
  res.end();
});
const base = server.url.replace(/\/events$/, '');
for (const st of [600, 700, 999]) {
  const s = createEventStream(`${base}/${st}`, { retryMs: 60_000 });
  const first = await new Promise((r) => {
    s.on('open', () => r('open'));
    s.on('error', (e) => r(`${e.code} status=${e.status} willReconnect=${e.willReconnect} cause=${e.cause?.message ?? ''}${e.cause?.cause ? ' <- ' + e.cause.cause.message : ''}`));
  });
  s.close();
  console.log(st, '->', first);
}
await server.close();
