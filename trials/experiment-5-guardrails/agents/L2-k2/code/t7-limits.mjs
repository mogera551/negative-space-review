// N-17: 文字列の長さの上限を超えたとき / W-20: retry 0 と即時の終わり / F-36: プロセスが終わるか
import { spawnSync } from 'node:child_process';
import { server, sse, rec, sleep, out, createEventStream } from './h.mjs';
const mode = process.argv[2];

if (mode === 'n17') {
  // 改行のない 1MiB のチャンクを送り続ける偽の fetch(メモリ内)
  const unhandled = [];
  if (process.argv[4] !== 'crash') process.on('unhandledRejection', (r) => unhandled.push(`${r?.name}: ${r?.message}`));
const LIMIT = Number(process.argv[5] ?? 700);
  const chunk = new TextEncoder().encode((process.argv[3] === 'data' ? '' : 'data: ') + 'a'.repeat(1 << 20));
  let sent = 0;
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(c) { if (process.argv[3] === 'data') { /* data 行を 1MiB ずつ */ } },
    pull(c) {
      if (sent >= LIMIT) return new Promise(() => {});
      sent++;
      if (process.argv[3] === 'data') c.enqueue(new TextEncoder().encode('data: ' + 'a'.repeat((1 << 20) - 8) + '\n'));
      else c.enqueue(sent === 1 ? chunk : chunk.subarray(6));
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const s = createEventStream('http://x.invalid/', { retryMs: 10 });
  const log = rec(s);
  await sleep(15000);
  console.log('N-17', process.argv[3], 'chunks pushed(MiB)', sent, 'events', log.map((e) => e.n === 'error' ? `error(${e.kind})` : e.n).join(' '), 'state', s.readyState, 'unhandled', JSON.stringify(unhandled));
  process.exit(0);
} else if (mode === 'f36') {
  // 親のサーバーに接続し、close() を呼び忘れる
  const s = createEventStream(process.argv[3]);
  s.on('open', () => console.log('open'));
} else if (mode === 'f36-retry') {
  globalThis.fetch = () => Promise.reject(new TypeError('x'));
  createEventStream('http://x.invalid/', { retryMs: 60000 });
} else {
  // W-20
  const srv = await server((req, res) => sse(res, 'retry: 0\ndata: x\n\n'));
  const s = createEventStream(srv.url, { retryMs: 1000 });
  let ticks = 0; const iv = setInterval(() => ticks++, 10);
  const t0 = process.cpuUsage();
  await sleep(1000);
  const cpu = process.cpuUsage(t0);
  out('W-20', 'reconnects in 1s', srv.reqs.length, 'setInterval(10ms) ticks', ticks, 'cpu ms', Math.round((cpu.user + cpu.system) / 1000));
  s.close(); clearInterval(iv); await srv.close();
  const { spawn } = await import('node:child_process');
  const srv2 = await server((req, res) => sse(res, 'data: x\n\n', false));
  for (const m of ['f36', 'f36-retry']) {
    const t = Date.now();
    const child = spawn(process.execPath, [new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), m, srv2.url], { stdio: ['ignore', 'pipe', 'inherit'] });
    let so = ''; child.stdout.on('data', (d) => { so += d; });
    const killer = setTimeout(() => child.kill(), 3000);
    const code = await new Promise((r) => child.on('exit', (c, sig) => r(sig ?? c)));
    clearTimeout(killer);
    out('F-36', m, 'child stdout', JSON.stringify(so.trim()), 'exit', code, 'elapsed', Date.now() - t, code === 'SIGTERM' ? '(did not exit by itself in 3s)' : '');
  }
  await srv2.close();
  process.exit(0);
}
