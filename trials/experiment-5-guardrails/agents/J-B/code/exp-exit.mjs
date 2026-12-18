// onIdle が解決した後、プロセスが自然に終わるか(サーバーは別プロセス)。
// 使い方: node exp-exit.mjs <X|Y|Z> <mode>
//   mode=stallresp: 本文を全部読んでから 200 + CL:1000000 で 1 バイトだけ返し、接続は開けたまま(X B-003/B-095)
//   mode=early200 / early413: 本文を読まずに応答し、読まずに接続を開けたまま(Z B-045/B-097)
//   mode=earlyslow: 応答本文を終えない早い 200 の後、ゆっくり読み続ける(Y B-034)
// 子プロセス(client)は 8 秒で打ち切る。打ち切られたら「プロセスが終わらない」。
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';

const [P, mode, role, port] = process.argv.slice(2);

if (role === 'server') {
  const srv = net.createServer((socket) => {
    socket.on('error', () => {});
    let buf = Buffer.alloc(0);
    let need = -1;
    let got = 0;
    let responded = false;
    socket.on('data', (d) => {
      if (mode === 'early200' || mode === 'early413' || mode === 'earlyslow') {
        if (!responded) {
          responded = true;
          const st = mode === 'early413' ? 413 : 200;
          socket.write(mode === 'earlyslow' ? `HTTP/1.1 ${st} X\r\nContent-Length: 100\r\n\r\nA` : `HTTP/1.1 ${st} X\r\nContent-Length: 0\r\n\r\n`);
        }
        socket.pause();
        if (mode === 'earlyslow') setTimeout(() => socket.resume(), 30);
        return;
      }
      if (responded) return;
      if (need < 0) {
        buf = Buffer.concat([buf, d]);
        const i = buf.indexOf('\r\n\r\n');
        if (i < 0) return;
        need = Number(/content-length: *(\d+)/i.exec(buf.subarray(0, i).toString('latin1'))[1]);
        got = buf.length - i - 4;
      } else got += d.length;
      if (got >= need) {
        responded = true;
        socket.write('HTTP/1.1 200 OK\r\nContent-Length: 1000000\r\n\r\nA');
      }
    });
  });
  srv.listen(0, '127.0.0.1', () => console.log(srv.address().port));
} else if (role === 'client') {
  const { makeQueue } = await import('./lib.mjs');
  const t0 = Date.now();
  const q = await makeQueue(P, { endpoint: `http://127.0.0.1:${port}/up`, concurrency: 1, retries: 0 }, { timeoutMs: 1500 });
  const size = mode === 'stallresp' ? 1000 : 4 * 1024 * 1024;
  for (let i = 0; i < 2; i++) q.add({ name: `f${i}`, data: new Uint8Array(size) });
  q.on('done', () => console.log('done', Date.now() - t0, 'ms'));
  q.on('failed', (e) => console.log('failed', e.error.message, Date.now() - t0, 'ms'));
  process.on('exit', () => console.log('client exit', Date.now() - t0, 'ms'));
  await q.onIdle();
  console.log('onIdle resolved', Date.now() - t0, 'ms');
} else {
  const server = spawn(process.execPath, [new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), P, mode, 'server'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const p = await new Promise((r) => server.stdout.once('data', (d) => r(String(d).trim())));
  const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), P, mode, 'client', p], { encoding: 'utf8', timeout: 8000 });
  console.log(`${P} ${mode}: client status=${r.status} signal=${r.signal}${r.signal ? '(8 秒で打ち切り=プロセスが終わらない)' : ''}`);
  console.log((r.stdout + r.stderr).trim());
  server.kill();
}
