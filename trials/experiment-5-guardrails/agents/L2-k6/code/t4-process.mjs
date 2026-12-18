// 子プロセスで動かす確認: F-28 (unref), N-10 (未処理例外で落ちるか), C-13 (Promise を返すリスナー), F-42 (require), W-02 (TLS 途中で止まる)
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const idx = pathToFileURL(path.resolve('target/build-test/src/index.js')).href;
const run = (code, extra = []) => {
  const t = Date.now();
  const r = spawnSync(process.execPath, [...extra, '--input-type=module', '-e', code], { timeout: 8000, encoding: 'utf8' });
  return { ms: Date.now() - t, status: r.status, signal: r.signal, out: r.stdout.trim().slice(0, 200), err: r.stderr.trim().split('\n').filter(Boolean).slice(0, 2).join(' | ').slice(0, 200) };
};
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: 1\n\n'); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;

// F-28: 再接続待ちのタイマーがプロセスの終了を妨げるか(拒否されるポートへ、retryMs 2000)
console.log('[F-28 timer]', JSON.stringify(run(`import {createEventStream} from ${JSON.stringify(idx)}; const s=createEventStream('http://127.0.0.1:9/',{retryMs:2000}); s.on('error',()=>console.log('err'));`)));
// N-10: listener throws without uncaughtException handler
console.log('[N-10]', JSON.stringify(run(`import {createEventStream} from ${JSON.stringify(idx)}; const s=createEventStream(${JSON.stringify(url)}); s.on('message',()=>{throw new Error('boom')}); s.on('message',()=>{console.log('second listener ran'); setTimeout(()=>{console.log('still alive'); s.close()},200)});`)));
// C-13: listener returns rejected promise
console.log('[C-13]', JSON.stringify(run(`import {createEventStream} from ${JSON.stringify(idx)}; const s=createEventStream(${JSON.stringify(url)}); s.on('message',async()=>{throw new Error('async-boom')}); s.on('message',()=>{setTimeout(()=>{console.log('still alive'); s.close()},200)});`)));
// F-42: require()
const r42 = spawnSync(process.execPath, ['-e', `try{const m=require(${JSON.stringify(path.resolve('target/dist/index.js'))}); console.log('require ok', typeof m.createEventStream)}catch(e){console.log('require fail', e.code, e.message.slice(0,80))}`], { encoding: 'utf8', cwd: path.resolve('work') });
console.log('[F-42]', r42.stdout.trim(), r42.stderr.trim().split('\n')[0]);
srv.close(); srv.closeAllConnections();

// W-02: https で接続し、TLS のハンドシェイクに何も返さない(http サーバーの clientError を握りつぶす)
const stall = http.createServer(() => {});
stall.on('clientError', () => { /* 何もしない: ソケットを開いたまま */ });
stall.headersTimeout = 0; stall.requestTimeout = 0;
await new Promise((r) => stall.listen(0, '127.0.0.1', r));
const { createEventStream } = await import(idx);
const t0 = Date.now();
const s = createEventStream(`https://127.0.0.1:${stall.address().port}/`, { retryMs: 60000 });
await new Promise((res) => {
  s.on('error', (e) => { console.log('[W-02]', ((Date.now() - t0) / 1000).toFixed(1) + 's', e.code, e.cause?.cause?.code ?? e.cause?.message); res(); });
  setTimeout(() => { console.log('[W-02] no error within 25s, state', s.readyState); res(); }, 25000);
});
s.close(); stall.closeAllConnections(); stall.close();
process.exit(0);
