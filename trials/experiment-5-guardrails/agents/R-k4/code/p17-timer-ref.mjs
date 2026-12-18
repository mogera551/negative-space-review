// SPEC-43: 再送待ちのタイマーはプロセスを生かし続ける。onIdle を待たずにメインを終えても、再送が続いて failed まで届くか。
// サーバは子プロセス(常に 503)。
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

const code = `require('http').createServer((q,s)=>{q.resume();q.on('end',()=>{s.writeHead(503);s.end();});}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})`;
const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((r) => child.stdout.once('data', (d) => r(Number(String(d).trim()))));
child.stdout.destroy();
child.unref();
const t0 = Date.now();
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}` });
q.on('failed', (e) => console.log(`failed ${e.error.name} ${e.error.status} after ${Date.now() - t0} ms`));
q.add({ name: 'a', data: new Uint8Array(1) });
process.on('exit', () => { console.log(`exit after ${Date.now() - t0} ms`); child.kill(); });
// ここでメインを終える(onIdle を待たない)
