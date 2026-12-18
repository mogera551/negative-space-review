// on/off のイベント名の検証、close() をリスナー内で呼んだ後の配送
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

function tryIt(label, fn) {
  try { fn(); console.log(label, '-> no throw'); }
  catch (e) { console.log(label, '->', e.constructor.name + ':', e.message); }
}

const s0 = createEventStream('http://127.0.0.1:1/', { signal: AbortSignal.abort() });
const f = () => {};
tryIt("on('foo', f)", () => s0.on('foo', f));
tryIt("off('foo', f)", () => s0.off('foo', f));
tryIt("on('toString', f)", () => s0.on('toString', f));
tryIt("off('toString', f)", () => s0.off('toString', f));
tryIt("on('__proto__', f)", () => s0.on('__proto__', f));
tryIt("on('message', 123)", () => s0.on('message', 123));

// A: close() を 1 つ目のリスナーで呼ぶ → 2 つ目のリスナーにも届くか
const server = await startServer((_q, res) => {
  sse(res);
  res.write('id: 1\ndata: a\n\nid: 2\n\nretry: 5\n\n');
});
const s = createEventStream(server.url, { retryMs: 1000 });
const log = [];
s.on('message', (ev) => { log.push(`L1 message ${ev.data}`); s.close(); });
s.on('message', (ev) => log.push(`L2 message ${ev.data} (readyState=${s.readyState})`));
s.on('close', () => log.push('close'));
await sleep(200);
console.log('order:', JSON.stringify(log));
console.log('lastEventId after close:', JSON.stringify(s.lastEventId));

// B: open リスナー 1 が close() → open リスナー 2 は?
const s2 = createEventStream(server.url);
const log2 = [];
s2.on('open', () => { log2.push('L1 open'); s2.close(); });
s2.on('open', () => log2.push(`L2 open (readyState=${s2.readyState})`));
s2.on('close', () => log2.push('close'));
await sleep(200);
console.log('order2:', JSON.stringify(log2));
await server.close();
