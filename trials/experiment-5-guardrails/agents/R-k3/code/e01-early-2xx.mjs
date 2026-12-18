// E1: サーバーが本文を読み終える前に 2xx を返したとき。
// done が出るか、progress の最後が total に届くか、送信側の接続はどうなるか。
import { serve, record, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

let bytesReceived = 0;
const s = await serve((req, res) => {
  req.on('data', (c) => (bytesReceived += c.length));
  // 本文を少しだけ受け取ったところで 200 を返す(読みは続ける)
  setTimeout(() => {
    res.statusCode = 200;
    res.end('early');
  }, 20);
});

const total = 64 * 1024 * 1024; // 64 MiB
const queue = createUploadQueue({ endpoint: s.endpoint });
const ev = record(queue);
const id = queue.add({ name: 'big', data: new Uint8Array(total) });
const t0 = Date.now();
await queue.onIdle();
console.log('onIdle after', Date.now() - t0, 'ms');
const prog = ev.filter((e) => e.type === 'progress');
console.log('progress count', prog.length, 'last sent', prog.at(-1)?.sent, 'total', total);
console.log('terminal', ev.filter((e) => e.type !== 'progress').map((e) => e.type));
await sleep(500);
console.log('server received bytes (500ms after idle):', bytesReceived, 'open conns:', s.openConns());
await sleep(2000);
console.log('server received bytes (2.5s after idle):', bytesReceived, 'open conns:', s.openConns());
await s.close();
