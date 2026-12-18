// W-06 / P-03(応答ヘッダーが来ない)と W-11 / P-09(本文が来ない)の出口を、実際に約 300 秒待って確かめる。2 つを並行に走らせる。
import { createEventStream, startServer, sleep } from './lib.mjs';
const held = [];
const srv = await startServer((req, res) => {
  held.push(res);
  if (req.url === '/hold') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': hold\n'); }
  // /silent は何も返さない
});
const t0 = Date.now();
const run = (label, path) => new Promise((resolve) => {
  const s = createEventStream(`${srv.base}${path}`, { retryMs: 600000 });
  s.on('error', (e) => { const sec = ((Date.now() - t0) / 1000).toFixed(1); s.close(); resolve(`${label}: ${sec} 秒で error(${e.kind}) cause=${e.cause?.code ?? e.cause?.name ?? ''}/${e.cause?.cause?.code ?? e.cause?.cause?.name ?? ''}`); });
});
const results = await Promise.race([
  Promise.all([run('W-06 応答ヘッダーが来ない', '/silent'), run('W-11 本文が来ない', '/hold')]),
  sleep(340000).then(() => ['340 秒で出口なし']),
]);
for (const r of results) console.log(r);
await srv.close();
process.exit(0);
