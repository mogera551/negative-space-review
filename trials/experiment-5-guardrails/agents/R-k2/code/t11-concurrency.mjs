// SPEC-23: 同時に存在する接続は 1 本まで。本文を送り続ける 503 / 本文を送り続ける text/html の 200 を retry 0 で回す
import { createEventStream, server, delay } from './lib.mjs';

for (const [label, status, ct] of [['503 streaming body', 503, 'text/html'], ['200 text/html streaming', 200, 'text/html'], ['200 sse then socket destroy', 200, 'text/event-stream']]) {
  let active = 0, max = 0;
  const srv = await server((req, res) => {
    active++; max = Math.max(max, active);
    res.on('close', () => { active--; clearInterval(iv); });
    res.writeHead(status, { 'content-type': ct });
    const iv = setInterval(() => res.write('x'.repeat(1024)), 1);
    if (label.includes('destroy')) setTimeout(() => res.socket?.destroy(), 5);
  });
  const s = createEventStream(srv.url, { retryMs: 0 });
  await delay(300);
  s.close();
  await delay(50);
  srv.close();
  console.log(label, 'requests', srv.requests.length, 'max concurrent at server', max);
}
process.exit(0);
