// E20: (1) endpoint の種類: localhost(IPv4 だけで待ち受け)、IPv6 リテラル、user:pass@ 付き(Authorization が付くか)
//      (2) イベントの中身のオブジェクトが全リスナーで共有されるか(1 つ目のリスナーが書き換えると 2 つ目に見えるか)
import http from 'node:http';
import { serve, readBody } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const s = await serve(async (req, res) => {
  await readBody(req);
  console.log('  server got', req.url, 'host=', req.headers.host, 'auth=', req.headers.authorization ?? '(なし)');
  res.end();
});
async function send(endpoint) {
  const q = createUploadQueue({ endpoint });
  let r = '';
  q.on('done', () => (r = 'done'));
  q.on('failed', (e) => (r = 'failed ' + (e.error.code ?? e.error.message)));
  q.add({ name: 'f', data: new Uint8Array(3) });
  await q.onIdle();
  console.log(endpoint, '=>', r);
}
await send(`http://localhost:${s.port}/up`);
await send(`http://user:p%40ss@127.0.0.1:${s.port}/up`);

// IPv6
const s6 = http.createServer(async (req, res) => {
  await readBody(req);
  console.log('  v6 server got', req.url, 'host=', req.headers.host);
  res.end();
});
const ok6 = await new Promise((r) => {
  s6.once('error', () => r(false));
  s6.listen(0, '::1', () => r(true));
});
if (ok6) {
  await send(`http://[::1]:${s6.address().port}/up`);
  s6.close();
} else console.log('IPv6 で待ち受けできないので省略');

// (2)
const q = createUploadQueue({ endpoint: s.endpoint });
const seen = [];
q.on('progress', (e) => {
  e.sent = -1;
  e.id = 'mutated';
});
q.on('progress', (e) => seen.push(`${e.id}:${e.sent}`));
q.add({ name: 'm', data: new Uint8Array(3) });
await q.onIdle();
console.log('(2) 2 つ目のリスナーが見た値:', seen);
await s.close();
