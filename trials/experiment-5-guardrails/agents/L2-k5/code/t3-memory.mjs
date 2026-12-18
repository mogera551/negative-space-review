// N-05 / W-12 / W-13: 改行(または空行)が来ないまま本文が届き続けるとき、メモリは際限なく増えるか。
// mode: noline(改行なし) / noblank(data 行だけ、空行なし) / control(同じ量を空行で区切る)
// 経路: http(部品の本体経由) / parser(解析器を直接)
import { createEventStream, startServer, sleep } from './lib.mjs';
import { EventStreamParser } from '../target/dist/parser.js';

const mode = process.argv[2] ?? 'noline';
const path = process.argv[3] ?? 'http';
const TOTAL_MB = Number(process.argv[4] ?? 300);
const piece = 'x'.repeat(1024 * 1024);
const chunkFor = () => (mode === 'noline' ? piece : mode === 'noblank' ? `data: ${piece}\n` : `data: ${piece}\n\n`);
const mb = () => Math.round(process.memoryUsage().heapUsed / 1048576);

globalThis.gc?.();
const before = mb();
if (path === 'parser') {
  const p = new EventStreamParser('');
  const enc = new TextEncoder();
  const bytes = enc.encode(chunkFor());
  let msgs = 0;
  for (let i = 0; i < TOTAL_MB; i++) msgs += p.feed(bytes).length;
  globalThis.gc?.();
  console.log(`[parser ${mode}] ${TOTAL_MB}MB 投入: heapUsed ${before}MB → ${mb()}MB, 項目=${msgs}`);
} else {
  let sent = 0;
  const srv = await startServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const pump = () => {
      while (sent < TOTAL_MB) { sent++; if (!res.write(chunkFor())) { res.once('drain', pump); return; } }
    };
    pump();
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 60000 });
  let msgs = 0; s.on('message', () => msgs++);
  while (sent < TOTAL_MB) await sleep(50);
  await sleep(500);
  globalThis.gc?.();
  console.log(`[http ${mode}] ${TOTAL_MB}MB 送信: heapUsed ${before}MB → ${mb()}MB, message=${msgs}, readyState=${s.readyState}`);
  s.close();
  await srv.close();
}
