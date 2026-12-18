// 再接続を繰り返したときの heapUsed の推移(線形に増えるか)。
import { serve, sleep, createEventStream } from './util.mjs';
const srv = await serve((req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.end('id: 1\ndata: x\n\n');
  srv.requests.length = 0; // テスト用サーバーの記録が増え続けないようにする
});
let opens = 0;
const s = createEventStream(`${srv.base}/`, { retryMs: 0 });
s.on('open', () => { opens++; });
await sleep(1000);
for (let i = 0; i < 6; i++) {
  await sleep(3000);
  global.gc();
  console.log(`opens=${opens} heapUsed=${Math.round(process.memoryUsage().heapUsed / 1024)} KiB`);
}
s.close();
await srv.stop();
