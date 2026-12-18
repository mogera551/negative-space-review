// 生成時の入力(F-01, F-02, F-09〜F-13, S-01〜S-03, S-06, S-18, S-28, F-54)、F-39、V-19、C-15、
// C-12(async リスナーの reject)、W-33/N-29(閉じたらプロセスが終わるか)、P-16(TLS の握手で止まる)
import net from 'node:net';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createEventStream, startServer, sse, sleep } from './lib.mjs';

const srv = await startServer((req, res) => { sse(res); res.write('data: a\n\n'); });
const tryCreate = (label, url, opts) => {
  try { const s = createEventStream(url, opts); console.log(label, '→ 受け付けた readyState=', s.readyState); s.close(); }
  catch (e) { console.log(label, '→', e.name, e.message.slice(0, 60)); }
};
tryCreate('F-01 url=123', 123);
tryCreate('F-01 url={toString}', { toString: () => `${srv.base}/` });
tryCreate('F-02 相対 URL', '/events');
tryCreate('S-01 空文字列', '');
tryCreate('S-02 前後の空白', `  ${srv.base}/  `);
tryCreate('S-03 大文字 scheme', srv.base.replace('http', 'HTTP'));
tryCreate('S-06 ポート範囲外', 'http://127.0.0.1:99999/');
tryCreate('F-09 headers: undefined', `${srv.base}/`, { headers: undefined });
tryCreate('F-10 signal: undefined', `${srv.base}/`, { signal: undefined });
tryCreate('F-11 retryMs: undefined', `${srv.base}/`, { retryMs: undefined });
tryCreate('F-12 headers: null', `${srv.base}/`, { headers: null });
// 別 realm の AbortSignal は vm の新しいコンテキストに AbortController がないため作れなかった(未確認)
tryCreate('F-13 AbortSignal に似たもの', `${srv.base}/`, { signal: { aborted: false, addEventListener() {}, removeEventListener() {} } });
tryCreate('S-18 retryMs -0', `${srv.base}/`, { retryMs: -0 });
tryCreate('S-28 options 配列', `${srv.base}/`, []);
tryCreate('S-28 options 関数', `${srv.base}/`, () => {});
tryCreate('F-08 知らない項目 method:POST', `${srv.base}/`, { method: 'POST', retryms: 1 });
tryCreate('S-10 値に LF', `${srv.base}/`, { headers: { a: 'x\ny' } });

{ // F-54, F-39, V-19, C-15
  const s = createEventStream(`${srv.base}/`);
  try { s.readyState = 'open'; console.log('F-54 代入: 例外なし, readyState=', s.readyState); } catch (e) { console.log('F-54 代入:', e.name); }
  const seen = [];
  s.on('message', function (m) { seen.push(`this=${this === undefined ? 'undefined' : typeof this}`); m.data = 'changed'; });
  s.on('message', (m) => seen.push(`2つ目の data=${m.data}`));
  await sleep(100);
  s.close();
  s.on('close', () => seen.push('close()後に登録した close リスナーが呼ばれた'));
  await sleep(10);
  console.log('C-15/V-19/F-39:', seen.join(' | '));
}

// C-12: async リスナーの reject は unhandledRejection になり、既定ではプロセスが落ちるか(子プロセス)
{
  const code = `import('${new URL('../target/dist/index.js', import.meta.url).href}').then(async ({createEventStream})=>{
    const http=await import('node:http');const s0=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/event-stream'});r.write('data: a\\n\\n');});
    await new Promise(r=>s0.listen(0,'127.0.0.1',r));
    const s=createEventStream('http://127.0.0.1:'+s0.address().port+'/');
    s.on('message', async()=>{throw new Error('async listener failed')});
    s.on('message', ()=>console.log('2 つ目のリスナーは呼ばれた'));
    setTimeout(()=>{console.log('500ms 生き残った');s.close();s0.close();s0.closeAllConnections();},500);});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 5000 });
  console.log(`C-12 子プロセス: exit=${r.status} stdout=${r.stdout.trim().replace(/\n/g, ' / ')} stderr=${(r.stderr.match(/Error: async listener failed/) ?? [''])[0]}`);
}

// W-33 / N-29: OPEN で close() したあと、ほかに何もなければプロセスは終わるか(子プロセス、サーバーは別プロセスにしない代わりに unref)
{
  const code = `import('${new URL('../target/dist/index.js', import.meta.url).href}').then(async ({createEventStream})=>{
    const http=await import('node:http');const s0=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/event-stream'});r.write('data: a\\n\\n');});
    await new Promise(r=>s0.listen(0,'127.0.0.1',r)); s0.unref();
    const t0=Date.now();
    const s=createEventStream('http://127.0.0.1:'+s0.address().port+'/',{retryMs:60000});
    s.on('message',()=>{s.close();});
    s.on('close',()=>console.log('close 配信'));
    process.on('exit',()=>console.log('exit after', Date.now()-t0,'ms'));});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 8000 });
  console.log(`W-33/N-29 OPEN で close(): exit=${r.status} signal=${r.signal} stdout=${r.stdout.trim().replace(/\n/g, ' / ')}`);
}

// P-16: TLS の握手で止まる(TCP は受け付けるが何も返さない)。どれだけで出口に来るか
{
  const sockets = [];
  const tcp = net.createServer((sock) => { sockets.push(sock); });
  await new Promise((r) => tcp.listen(0, '127.0.0.1', r));
  const s = createEventStream(`https://127.0.0.1:${tcp.address().port}/`, { retryMs: 60000 });
  const t0 = Date.now();
  const e = await Promise.race([new Promise((r) => s.on('error', r)), sleep(20000).then(() => null)]);
  console.log(`P-16 TLS 握手で止まる: ${e ? `${Date.now() - t0}ms で error(${e.kind}) cause=${e.cause?.cause?.code ?? e.cause?.cause?.name ?? e.cause?.message}` : '20 秒で出口なし'}`);
  s.close();
  sockets.forEach((x) => x.destroy()); tcp.close();
}
await srv.close();
