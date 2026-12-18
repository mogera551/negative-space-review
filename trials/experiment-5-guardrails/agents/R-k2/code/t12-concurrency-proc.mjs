// t11 の 503 の場合を、サーバーを別プロセスにして確かめる(同じイベントループの順序の影響を除く)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'server') {
  let active = 0, max = 0, count = 0;
  const srv = http.createServer((req, res) => {
    count++; active++; max = Math.max(max, active);
    const iv = setInterval(() => res.write('x'.repeat(1024)), 1);
    res.on('close', () => { active--; clearInterval(iv); });
    res.writeHead(503, { 'content-type': 'text/html' });
  });
  srv.listen(0, '127.0.0.1', () => process.stdout.write(JSON.stringify({ port: srv.address().port }) + '\n'));
  process.stdin.on('data', () => { process.stdout.write(JSON.stringify({ count, max }) + '\n'); process.exit(0); });
} else {
  const { createEventStream } = await import('../target/dist/index.js');
  const retryMs = Number(process.argv[2] ?? 0);
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'server'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = [];
  child.stdout.on('data', (d) => lines.push(...d.toString().trim().split('\n')));
  while (lines.length === 0) await new Promise((r) => setTimeout(r, 10));
  const { port } = JSON.parse(lines.shift());
  const s = createEventStream(`http://127.0.0.1:${port}/`, { retryMs });
  await new Promise((r) => setTimeout(r, 1000));
  s.close();
  await new Promise((r) => setTimeout(r, 100));
  child.stdin.write('report\n');
  while (lines.length === 0) await new Promise((r) => setTimeout(r, 10));
  console.log('retryMs', retryMs, 'server saw', lines.shift());
}
