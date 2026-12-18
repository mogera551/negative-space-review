// 別プロセスで動かす偽のサーバ。ポートを標準出力に書く。
// 引数 'hang-body': 200 の応答ヘッダの後、応答本文を終えない。
import http from 'node:http';
const mode = process.argv[2] ?? 'ok';
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    if (mode === 'hang-body') { res.writeHead(200, { 'content-length': '100' }); res.write('x'); return; }
    res.writeHead(200); res.end();
  });
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
