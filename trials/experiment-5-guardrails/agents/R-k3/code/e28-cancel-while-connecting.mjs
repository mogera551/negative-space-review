// E28: 接続の確立中に cancel() したとき。e17 と同じく、確かめの中だけ agent の createConnection を
// 差し替えてソケットを「接続中」のまま 500 ms 置いてからローカルの偽サーバーにつなぐ。
// 確かめること: cancel が true、failed(AbortError)が 1 回、後から done が出ない、サーバーに要求が届かない、
// 次のファイルが空いた枠で始まる。
import http from 'node:http';
import net from 'node:net';
import { serve, readBody, record, sleep } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const got = [];
const s = await serve(async (req, res) => {
  await readBody(req);
  got.push(req.url);
  res.end();
});
const sockets = [];
http.globalAgent.createConnection = () => {
  const sock = new net.Socket();
  sock.connecting = true;
  sockets.push(sock);
  setTimeout(() => {
    if (!sock.destroyed) sock.connect(s.port, '127.0.0.1');
  }, 500);
  return sock;
};
const q = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
const ev = record(q);
const a = q.add({ name: 'a', data: new Uint8Array(10) });
const b = q.add({ name: 'b', data: new Uint8Array(10) });
await sleep(100);
console.log('cancel(a) ->', q.cancel(a), '| a のソケット destroyed:', sockets[0]?.destroyed);
await q.onIdle();
await sleep(700);
console.log('server got', got);
console.log('a のイベント', ev.filter((e) => e.id === a).map((e) => e.type + (e.error ? ':' + e.error.split(':')[0] : '')));
console.log('b のイベント', ev.filter((e) => e.id === b && e.type !== 'progress').map((e) => e.type));
await s.close();
