// SPEC-25 は name の '.' と '..' だけを拒む(理由: URL の正規化で別の階層を指す)。
// '/' を含む '../x' などは受け付けられ、%2F に符号化して送られる。
// %2F や %5C を区切りとして復号するサーバでは、上の階層を指しうる。実際に送られる要求の行を記録する。
import http from 'node:http';
import path from 'node:path';
import { createUploadQueue } from '../target/dist/index.js';

const urls = [];
const server = http.createServer((req, res) => { urls.push(req.url); req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}/uploads/user1/` });
for (const name of ['../user2/a.txt', '..\\..\\etc\\x', '../../../etc/passwd']) {
  try { q.add({ name, data: new Uint8Array(1) }); } catch (e) { console.log('rejected', name, e.message); }
}
await q.onIdle();
for (const u of urls) {
  const decoded = decodeURIComponent(u);
  console.log(`request-target: ${u}  ->  decoded+normalized: ${path.posix.normalize(decoded.replace(/\\/g, '/'))}`);
}
server.closeAllConnections();
server.close();
