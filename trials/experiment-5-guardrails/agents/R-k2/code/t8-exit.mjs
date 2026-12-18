// close() の後にプロセスが終わるか(資源が残らないか)。子プロセスで、状態ごとに確かめる。
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

if (process.argv[2] === 'child') {
  const { createEventStream } = await import('../target/dist/index.js');
  const [, , , url, mode] = process.argv;
  const s = createEventStream(url, { retryMs: 60000 });
  s.on('open', () => { if (mode === 'open') setTimeout(() => s.close(), 50); });
  s.on('error', () => { if (mode === 'waiting') s.close(); });
  if (mode === 'connecting') setTimeout(() => s.close(), 100);
} else {
  const srv = http.createServer((req, res) => {
    if (req.url === '/hang') return;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (req.url === '/end') res.end('data: x\n\n'); else res.write('data: x\n\n');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  for (const [mode, path] of [['connecting', 'hang'], ['open', 'open'], ['waiting', 'end']]) {
    const t0 = Date.now();
    const code = await new Promise((resolve) => {
      const c = spawn(process.execPath, [fileURLToPath(import.meta.url), 'child', base + path, mode], { stdio: 'inherit' });
      const killer = setTimeout(() => { c.kill(); resolve('killed after 5s'); }, 5000);
      c.on('exit', (code) => { clearTimeout(killer); resolve(code); });
    });
    console.log(mode, 'exit:', code, 'in', Date.now() - t0, 'ms');
  }
  srv.closeAllConnections(); srv.close();
}
