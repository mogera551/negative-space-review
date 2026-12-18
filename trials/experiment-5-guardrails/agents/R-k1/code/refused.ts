// 接続できない endpoint(閉じたポート)へ既定の設定で送ったとき: 送り直しの回数・間隔・failed の error
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

// 空きポートを取ってすぐ閉じ、そのポートを使う
const tmp = http.createServer();
await new Promise<void>((r) => tmp.listen(0, '127.0.0.1', r));
const port = (tmp.address() as AddressInfo).port;
await new Promise<void>((r) => tmp.close(() => r()));

const t0 = Date.now();
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up` });
const prog: string[] = [];
q.on('progress', (e) => prog.push(`${Date.now() - t0}:${e.sent}`));
q.on('failed', (e) => console.log(`${Date.now() - t0}ms failed ${e.error.name} ${(e.error as NodeJS.ErrnoException).code ?? ''}`));
q.on('done', () => console.log('done?!'));
q.add({ name: 'f', data: new Uint8Array(100) });
await q.onIdle();
console.log(`${Date.now() - t0}ms idle; progress(ms:sent) = ${prog.join(' ')}`);
