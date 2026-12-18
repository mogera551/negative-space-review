// E17: 無通信タイムアウトが「接続が確立するまで」の間にも効くか。
// 外へ通信せずに「つながらないまま止まる接続」を作るため、この確かめの中だけ
// http.globalAgent.createConnection を差し替え、ソケットを connecting のまま 2 秒置いてから
// ローカルの偽サーバーにつなぐ。timeoutMs = 300 ms。
// 接続中にもタイムアウトが効くなら ~300ms で UploadTimeoutError、効かないなら ~2 秒後に done。
import http from 'node:http';
import net from 'node:net';
import { serve, readBody, record } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const s = await serve(async (req, res) => {
  await readBody(req);
  res.end('ok');
});
const agent = http.globalAgent;
agent.createConnection = (options, cb) => {
  const sock = new net.Socket();
  sock.connecting = true; // つなごうとしている状態に見せる
  setTimeout(() => sock.connect(s.port, '127.0.0.1'), 2000);
  return sock;
};
const q = createUploadQueueWith({ endpoint: s.endpoint, retries: 0 }, { timeoutMs: 300 });
const ev = record(q);
const t0 = Date.now();
q.add({ name: 'x', data: new Uint8Array(10) });
await q.onIdle();
console.log('after', Date.now() - t0, 'ms', ev.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type));
await s.close();
