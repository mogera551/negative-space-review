// SPEC-56 と SPEC-54: 空行で閉じられていない retry 行(行末はある)が、本文の終わりの後の再接続間隔に効くか
import { createEventStream, server, delay, sse } from './lib.mjs';

const times = [];
const srv = await server((req, res, i) => {
  times.push(Date.now());
  sse(res);
  if (i === 0) res.end('data: a\n\nretry: 50\n'); // retry の後に空行なし
  else res.write('data: b\n\n');
});
const s = createEventStream(srv.url, { retryMs: 3000 });
await delay(500);
s.close(); srv.close();
console.log('requests', times.length, 'gap ms', times.length > 1 ? times[1] - times[0] : '-');
process.exit(0);
