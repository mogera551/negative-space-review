// options.headers の Last-Event-ID に制御文字(\x01)を入れた場合: 作成時に拒否されるか、最初の接続から失敗し続けるか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.write('data: y\n\n'); });
let s;
try {
  s = createEventStream(server.url, { retryMs: 20, headers: { 'Last-Event-ID': 'a\x01b' } });
  console.log('created (no sync throw)');
} catch (e) {
  console.log('sync throw', e.message);
  process.exit(0);
}
const errs = [];
s.on('error', (e) => errs.push(`${e.code}:${e.cause?.cause?.message ?? e.cause?.message}`));
await sleep(300);
console.log('readyState', s.readyState, 'requests at server', server.reqs.length, 'errors', errs.length, errs[0]);
s.close();
await server.close();
