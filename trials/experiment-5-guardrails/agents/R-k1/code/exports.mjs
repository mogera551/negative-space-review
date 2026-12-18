// dist の公開面と、package.json の exports による遮り、IPv6 の endpoint を見る
import { createRequire } from 'node:module';
import http from 'node:http';
const mod = await import('../target/dist/index.js');
console.log('dist/index.js exports:', Object.keys(mod));
// target をパッケージ名で解決して、深い import が遮られるかを見る
const require = createRequire('D:/tmp/gm/R-k1/target/package.json');
try {
  console.log('self-reference upload-queue ->', require.resolve('upload-queue'));
} catch (e) {
  console.log('self-reference upload-queue ->', e.code);
}
try {
  await import('upload-queue/dist/queue.js');
  console.log('deep import OK');
} catch (e) {
  console.log('deep import ->', e.code);
}
// IPv6 の endpoint
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => res.end());
});
await new Promise((r) => server.listen(0, '::1', r));
const q = mod.createUploadQueue({ endpoint: `http://[::1]:${server.address().port}/up` });
q.on('done', () => console.log('IPv6 done'));
q.on('failed', (e) => console.log('IPv6 failed', e.error.message));
q.add({ name: 'v6', data: new Uint8Array(3) });
await q.onIdle();
server.close();
