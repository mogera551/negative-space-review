// idle になった後、プロセスが自然に終わるか(SPEC-43: idle の待ち行列はタイマーを持たない)。
// サーバは子プロセス。このプロセスは待ち行列を使い、onIdle の後は何もしない。
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createUploadQueue } from '../target/dist/index.js';

const mode = process.argv[2] ?? 'ok';
const child = spawn(process.execPath, [fileURLToPath(new URL('./p11-server-child.mjs', import.meta.url)), mode], { stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((r) => child.stdout.once('data', (d) => r(Number(String(d).trim()))));
child.stdout.destroy();
child.unref();
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}` });
q.on('done', () => console.log('done'));
q.add({ name: 'a', data: new Uint8Array(10) });
await q.onIdle();
const t0 = Date.now();
process.on('exit', () => { console.log(`exit ${Date.now() - t0} ms after idle`); child.kill(); });
console.log('idle; waiting for natural exit');
