// close() のあと、イベントループが残らずにプロセスが終わるか(子プロセスで測る)。
// 使い方: node t08-exit.mjs            (親: サーバーを立てて子を起動)
//         node t08-exit.mjs child URL MODE
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  const { createEventStream } = await import('../target/dist/index.js');
  const [, , , url, mode] = process.argv;
  const s = createEventStream(url, { retryMs: 50 });
  if (mode === 'open') s.on('open', () => s.close());
  if (mode === 'wait') s.on('error', () => setTimeout(() => s.close(), 10));
  if (mode === 'req') setTimeout(() => s.close(), 50);
  // fail(404) は自然に閉じる
} else {
  const server = http.createServer((req, res) => {
    if (req.url === '/open') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': x\n'); }
    else if (req.url === '/wait') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(); }
    else if (req.url === '/req') { /* hold */ }
    else { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const mode of ['open', 'wait', 'req', 'fail']) {
    const t0 = Date.now();
    const code = await new Promise((resolve) => {
      const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'child', `${base}/${mode}`, mode], { stdio: 'inherit' });
      const k = setTimeout(() => { p.kill(); resolve('killed after 5s'); }, 5000);
      p.on('exit', (c) => { clearTimeout(k); resolve(c); });
    });
    console.log(mode.padEnd(6), 'exit', code, 'in', Date.now() - t0, 'ms');
  }
  server.closeAllConnections();
  server.close();
}
