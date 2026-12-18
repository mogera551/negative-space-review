// 407 応答の扱い: fetch は何を投げるか、ストリームはどう動くか
import { startServer, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { res.writeHead(407, { 'proxy-authenticate': 'Basic realm="x"' }).end(); });
try {
  const r = await fetch(server.url);
  console.log('plain fetch status:', r.status);
} catch (e) {
  console.log('plain fetch threw:', e.constructor.name, e.message, '<-', e.cause?.message);
}
const s = createEventStream(server.url, { retryMs: 20 });
const errs = [];
s.on('error', (e) => errs.push(`${e.code}/${e.status}/${e.willReconnect}/${e.cause?.message}${e.cause?.cause ? ' <- ' + e.cause.cause.message : ''}`));
await sleep(300);
console.log('stream:', s.readyState, 'errors:', errs.length, errs[0], 'requests at server:', server.reqs.length);
s.close();
await server.close();
