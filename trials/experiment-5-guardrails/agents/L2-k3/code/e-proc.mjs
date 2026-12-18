// 子プロセスで確かめる: プロセスが落ちるか、終わるか
import { spawn, spawnSync } from 'node:child_process';
import { log } from './lib.mjs';
const run = (code, ms = 15000) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: import.meta.dirname, encoding: 'utf8', timeout: ms });
  return { status: r.status, signal: r.signal, ms: Date.now() - t0, out: (r.stdout + r.stderr).replace(/\s+/g, ' ').slice(0, 260) };
};
const head = `import { createUploadQueue } from '../target/dist/index.js'; import { server } from './lib.mjs';`;

// F-23: 関数でない listener を on した後、イベントが出るとプロセスが落ちるか
log('F-23', JSON.stringify(run(`${head}
  const s = await server(); const q = createUploadQueue({ endpoint: s.endpoint });
  q.on('done', 123); console.log('on accepted');
  q.add({ name: 'a', data: new Uint8Array(1) }); await q.onIdle(); console.log('idle reached'); await s.close();`)));
// 対照: 関数を渡す
log('F-23c', JSON.stringify(run(`${head}
  const s = await server(); const q = createUploadQueue({ endpoint: s.endpoint });
  q.on('done', () => {}); q.add({ name: 'a', data: new Uint8Array(1) }); await q.onIdle(); console.log('idle reached'); await s.close();`)));
// C-07: async リスナーが reject
log('C-07', JSON.stringify(run(`${head}
  const s = await server(); const q = createUploadQueue({ endpoint: s.endpoint });
  q.on('done', async () => { throw new Error('async-boom'); });
  q.add({ name: 'a', data: new Uint8Array(1) }); await q.onIdle(); console.log('idle reached'); await new Promise(r=>setTimeout(r,50)); console.log('still alive'); await s.close();`)));
// C-01: 同期リスナーが投げる(仕様どおり uncaughtException)
log('C-01', JSON.stringify(run(`${head}
  const s = await server(); const q = createUploadQueue({ endpoint: s.endpoint });
  process.on('uncaughtException', (e) => console.log('uncaught', e.message));
  let done = 0; q.on('progress', () => { throw new Error('sync-boom'); }); q.on('done', () => done++);
  q.add({ name: 'a', data: new Uint8Array(70000) }); await q.onIdle(); console.log('idle reached done=' + done); await s.close();`)));

// X-01/X-02: 早い 403 の後、クライアントのプロセスが終わるか(サーバーは別プロセス)
const srv = spawn(process.execPath, ['--input-type=module', '-e', `
  import http from 'node:http';
  const mode = process.argv[1];
  const s = http.createServer((req, res) => { req.on('error', () => {}); res.statusCode = 403; res.end('no'); });
  s.keepAliveTimeout = 0; s.requestTimeout = 0; s.headersTimeout = 0;
  s.listen(0, '127.0.0.1', () => console.log(s.address().port));`], { stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((r) => srv.stdout.once('data', (d) => r(String(d).trim())));
for (const size of [4 * 1024 * 1024, 100]) {
  const r = run(`import { createUploadQueue } from '../target/dist/index.js';
    const q = createUploadQueue({ endpoint: 'http://127.0.0.1:${port}/up', retries: 0 });
    q.on('failed', () => {}); q.add({ name: 'a', data: new Uint8Array(${size}) }); await q.onIdle(); console.log('idle at', Math.round(performance.now()));`, 12000);
  log('X-01-exit', `size=${size}`, JSON.stringify(r));
}
srv.kill();
process.exit(0);
