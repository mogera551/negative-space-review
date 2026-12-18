// Content-Type: B-068(X) B-027(Z) B-084 B-008(Y)
import { load, startServer, sleep, record } from './common.mjs';

async function run(name, label, setHeaders) {
  const mod = await load(name);
  const srv = await startServer((req, res) => {
    setHeaders(res);
    res.writeHead(200);
    res.write('data: hi\n\n');
  });
  const s = mod.createEventStream(srv.url, { retryMs: 100000 });
  const log = record(s);
  await sleep(250);
  s.close();
  await srv.close();
  console.log(`${name} [${label}] ${log.join(' | ').slice(0, 300)}`);
}
for (const n of ['X', 'Y', 'Z']) {
  await run(n, 'two headers', (res) => res.setHeader('content-type', ['text/event-stream', 'text/event-stream']));
  await run(n, 'html, event-stream', (res) => res.setHeader('content-type', 'text/html, text/event-stream'));
  await run(n, 'NBSP suffix', (res) => res.setHeader('content-type', Buffer.from('text/event-stream\u00a0', 'latin1').toString('latin1')));
  await run(n, 'tab prefix', (res) => res.setHeader('content-type', 'text/event-stream\t'));
}
