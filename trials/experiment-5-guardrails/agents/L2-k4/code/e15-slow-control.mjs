// W-08 の対照: e09 slow と同じ設定で、相手が「少しずつ読む」か「全く読まない」かだけを変える。
import { createUploadQueueWith, httpServer, record, race, fastDeps } from './lib.mjs';
const mode = process.argv[2] ?? 'trickle';
const srv = await httpServer((req, res) => {
  req.pause();
  if (mode === 'trickle') {
    const iv = setInterval(() => { req.resume(); setTimeout(() => req.pause(), 2); }, 150);
    req.on('close', () => clearInterval(iv));
    req.on('end', () => { clearInterval(iv); res.writeHead(200); res.end(); });
  }
});
const q = createUploadQueueWith({ endpoint: srv.url, retries: 0 }, fastDeps({ timeoutMs: 300, chunkSize: 16 * 1024 }));
const ev = record(q); const t0 = Date.now();
q.add({ name: 'a', data: new Uint8Array(24 * 1024 * 1024) });
const r = await race(q.onIdle(), 15000);
console.log(mode, 'onIdle', r, 'after', Date.now() - t0, 'ms; terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2]])));
await srv.close();
process.exit(0);
