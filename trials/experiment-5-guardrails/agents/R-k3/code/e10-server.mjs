// E10 用の偽サーバー(別プロセス)。本文を読まずに 503 を返し、接続はサーバーからは切らない。
import http from 'node:http';
const server = http.createServer((req, res) => {
  req.pause();
  res.statusCode = Number(process.argv[2] ?? 503);
  res.end('no');
});
server.keepAliveTimeout = 0;
server.requestTimeout = 0;
server.headersTimeout = 0;
let open = 0;
server.on('connection', (s) => {
  open++;
  s.on('close', () => open--);
});
server.listen(18765, '127.0.0.1', () => console.log('listening'));
const t0 = Date.now();
const iv = setInterval(() => console.log(`server t=${Math.round((Date.now() - t0) / 1000)}s open=${open}`), 10000);
setTimeout(() => {
  clearInterval(iv);
  server.closeAllConnections();
  server.close();
}, Number(process.argv[3] ?? 90000));
