// 資源の漏れ: (1) 共有 signal の abort リスナーが閉じたあとに外れるか (2) 再接続を多数繰り返したときのメモリ
import { getEventListeners } from 'node:events';
import { serve, sleep, createEventStream } from './util.mjs';

const srv = await serve((req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.end('id: 1\ndata: x\n\n');
});

// (1)
const ac = new AbortController();
const streams = [];
for (let i = 0; i < 20; i++) streams.push(createEventStream(`${srv.base}/`, { signal: ac.signal, retryMs: 100000 }));
console.log('abort listeners while open:', getEventListeners(ac.signal, 'abort').length);
for (const s of streams) s.close();
console.log('abort listeners after close():', getEventListeners(ac.signal, 'abort').length);
// 接続の失敗(404)で閉じた場合も外れるか
const srv404 = await serve((req, res) => { res.writeHead(404); res.end(); });
const s404 = createEventStream(`${srv404.base}/`, { signal: ac.signal });
await new Promise((r) => s404.on('close', r));
console.log('abort listeners after fail(404):', getEventListeners(ac.signal, 'abort').length);
await srv404.stop();

// (2)
let opens = 0;
const s = createEventStream(`${srv.base}/`, { retryMs: 0 });
s.on('open', () => { opens++; });
await sleep(1000);
global.gc?.();
const m1 = process.memoryUsage().heapUsed;
const o1 = opens;
await sleep(4000);
global.gc?.();
const m2 = process.memoryUsage().heapUsed;
console.log(`reconnects in window: ${opens - o1}, heapUsed delta: ${Math.round((m2 - m1) / 1024)} KiB, server requests total: ${srv.requests.length}`);
s.close();
await srv.stop();
