// P-07/P-08/P-09 の対照: 早い応答のとき、サーバ側の条件を 1 つずつ変える。公開 API、retries 1、8 MiB。
// a: connection: close + 本文を読まない(e09 と同じ)
// b: close ヘッダなし + 本文を読まない(既存テスト B-113 に近い)
// c: connection: close + 本文を読み続ける
import { createUploadQueue, httpServer, record, race } from './lib.mjs';
const out = (...a) => console.log(...a);
const variants = {
  a: (req, res, st) => { res.writeHead(st, { connection: 'close' }); res.end(); },
  b: (req, res, st) => { req.pause(); res.writeHead(st); res.end(); },
  c: (req, res, st) => { req.resume(); res.writeHead(st, { connection: 'close' }); res.end(); },
};
for (const [v, h] of Object.entries(variants)) for (const st of [201, 413]) {
  const srv = await httpServer((req, res) => h(req, res, st));
  const q = createUploadQueue({ endpoint: srv.url, retries: 1 });
  const ev = record(q);
  q.add({ name: 'a', data: new Uint8Array(8 * 1024 * 1024) });
  const r = await race(q.onIdle(), 5000);
  out(`variant ${v} status ${st}:`, r, 'attempts', srv.reqs.length, 'terminal', JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2], e[4]])));
  await srv.close();
}
process.exit(0);
