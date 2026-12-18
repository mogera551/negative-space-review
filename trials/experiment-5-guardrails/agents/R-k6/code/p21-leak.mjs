// 開いて閉じるのを繰り返したとき、ハンドルやタイマーが残らないか、ヒープが増え続けないか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.write('data: x\n\n'); });
function resources() {
  const r = process.getActiveResourcesInfo();
  const c = {};
  for (const k of r) c[k] = (c[k] ?? 0) + 1;
  return JSON.stringify(c);
}
async function cycle(n, mode) {
  for (let i = 0; i < n; i++) {
    const s = createEventStream(server.url, { retryMs: 5 });
    await new Promise((r) => {
      if (mode === 'open') s.on('message', () => { s.close(); r(); });
      else s.on('error', () => { s.close(); r(); }); // 再接続待ちの間に閉じる
    });
  }
}
console.log('start   ', resources());
await cycle(300, 'open');
await sleep(100);
globalThis.gc?.();
const h1 = process.memoryUsage().heapUsed;
await cycle(300, 'open');
await sleep(100);
globalThis.gc?.();
const h2 = process.memoryUsage().heapUsed;
console.log('after 600 open/close', resources(), 'heap delta (2nd 300):', Math.round((h2 - h1) / 1024), 'KiB');
await server.close();

// 再接続待ちの間に閉じた場合: タイマーが残らないか
const down = await startServer((_q, res) => res.writeHead(503).end());
const s = createEventStream(down.url, { retryMs: 60_000 });
await new Promise((r) => s.on('error', r));
console.log('waiting retry          ', JSON.stringify(process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length), 'Timeout(s)');
s.close();
console.log('after close in wait    ', JSON.stringify(process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length), 'Timeout(s)');
await down.close();
await sleep(50);
console.log('end     ', resources());
