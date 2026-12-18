// SPEC-75: C-WAIT のタイマーはイベントループを生かすか(unref しないか)。子プロセスで、EOF のあと再接続を待つ間に終わってしまわないかを見る。
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  const { createEventStream } = await import('../target/dist/index.js');
  const s = createEventStream(process.argv[3], { retryMs: 1500 });
  let opens = 0;
  s.on('open', () => { opens++; if (opens === 2) { console.log('reconnected after wait'); s.close(); } });
} else {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const t0 = Date.now();
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'child', `http://127.0.0.1:${server.address().port}/`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.on('exit', (c) => { console.log('child exit', c, 'after', Date.now() - t0, 'ms; stdout:', JSON.stringify(out.trim())); server.close(); });
}
