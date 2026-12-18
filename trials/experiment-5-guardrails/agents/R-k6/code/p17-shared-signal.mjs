// 1 つの AbortSignal を多数のストリームで共有したとき: 警告、abort で全部閉じるか、閉じたあとリスナーが残らないか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';
import { getEventListeners } from 'node:events';

const warnings = [];
process.on('warning', (w) => warnings.push(`${w.name}: ${w.message.split('\n')[0]}`));

const server = await startServer((_q, res) => { sse(res); res.write('data: x\n\n'); });
const ac = new AbortController();
const streams = [];
let closes = 0;
for (let i = 0; i < 20; i++) {
  const s = createEventStream(server.url, { signal: ac.signal, retryMs: 10_000 });
  s.on('close', () => closes++);
  streams.push(s);
}
await sleep(200);
console.log('abort listeners on shared signal while open:', getEventListeners(ac.signal, 'abort').length);
// 半分は close() で閉じる → リスナーが外れるか
for (const s of streams.slice(0, 10)) s.close();
console.log('after closing 10 streams:', getEventListeners(ac.signal, 'abort').length);
ac.abort();
await sleep(50);
console.log('closes:', closes, 'states:', [...new Set(streams.map((s) => s.readyState))]);
console.log('warnings:', JSON.stringify(warnings));
await server.close();
