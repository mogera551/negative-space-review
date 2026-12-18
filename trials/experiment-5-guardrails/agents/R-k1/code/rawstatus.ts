// node:http のサーバーで、応答の状態行だけを生のバイトで書いて返す。
// 状態コードが 3 桁の数字だが 100 未満(099・000)、数字でない、4 桁などのとき、待ち行列がどうなるかを見る。
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createUploadQueue } from '../target/src/index.ts';

process.on('unhandledRejection', (e) => {
  console.log('  UNHANDLED REJECTION:', (e as Error).name, (e as Error).message);
});

const lines = (process.argv[2] ?? '099,000,abc,1000,2000').split(',');
for (const code of lines) {
  let attempts = 0;
  const server = http.createServer((req) => {
    attempts++;
    req.resume();
    req.on('end', () => {
      req.socket.write(`HTTP/1.1 ${code} X\r\ncontent-length: 0\r\nconnection: close\r\n\r\n`);
      req.socket.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;
  const q = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/up`, retries: 1 });
  const result: string[] = [];
  q.on('done', () => result.push('done'));
  q.on('failed', (e) => result.push(`failed ${e.error.name} ${(e.error as NodeJS.ErrnoException).code ?? ''} ${e.error.message}`));
  q.add({ name: 'f', data: new Uint8Array(3) });
  const resolved = await Promise.race([q.onIdle().then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
  console.log(`status line "${code}": onIdle ${resolved ? 'resolved' : 'NOT resolved within 3s'}; attempts=${attempts}; ${result.join(' | ')}`);
  server.closeAllConnections();
  server.close();
}
