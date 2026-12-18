// N-10 / C-13: リスナーの例外・reject でプロセスが落ちるか(子プロセス、非同期 spawn)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const idx = pathToFileURL(path.resolve('target/build-test/src/index.js')).href;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: 1\n\n'); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const run = (code) => new Promise((res) => {
  const c = spawn(process.execPath, ['--input-type=module', '-e', code]);
  let out = '', err = '';
  c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (err += d));
  const t = setTimeout(() => c.kill(), 5000);
  c.on('close', (status) => { clearTimeout(t); res({ status, out: out.trim(), err: err.split('\n').filter((l) => /Error|boom/.test(l)).slice(0, 2).join(' | ').slice(0, 160) }); });
});
const body = (listener) => `import {createEventStream} from ${JSON.stringify(idx)}; const s=createEventStream(${JSON.stringify(url)}); s.on('message',${listener}); s.on('message',()=>{console.log('second listener ran'); setTimeout(()=>{console.log('still alive'); s.close()},300)});`;
console.log('[N-10 sync throw]', JSON.stringify(await run(body(`()=>{throw new Error('boom')}`))));
console.log('[C-13 async reject]', JSON.stringify(await run(body(`async()=>{throw new Error('async-boom')}`))));
console.log('[control no throw]', JSON.stringify(await run(body(`()=>{}`))));
srv.closeAllConnections(); srv.close();
