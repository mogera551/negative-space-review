// E29: 名前解決(DNS の lookup)に時間がかかるとき、無通信タイムアウトが効くか。
// 外部の DNS には問い合わせない。確かめの中だけ dns.lookup を差し替え、"slow.test" を 2 秒後に 127.0.0.1 と答える。
// timeoutMs 300。名前解決中にもタイムアウトが効くなら ~300ms で UploadTimeoutError、効かないなら ~2 秒後に done。
import dns from 'node:dns';
import { serve, readBody, record } from './lib.mjs';

const orig = dns.lookup;
let used = 0;
dns.lookup = function (hostname, options, cb) {
  if (typeof options === 'function') {
    cb = options;
    options = {};
  }
  if (hostname === 'slow.test') {
    used++;
    setTimeout(() => {
      if (options && options.all) cb(null, [{ address: '127.0.0.1', family: 4 }]);
      else cb(null, '127.0.0.1', 4);
    }, 2000);
    return;
  }
  return orig.call(this, hostname, options, cb);
};
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const s = await serve(async (req, res) => {
  await readBody(req);
  res.end();
});
const q = createUploadQueueWith({ endpoint: `http://slow.test:${s.port}/up`, retries: 0 }, { timeoutMs: 300 });
const ev = record(q);
const t0 = Date.now();
q.add({ name: 'x', data: new Uint8Array(10) });
await q.onIdle();
console.log('lookup 差し替えが使われた回数', used, '| after', Date.now() - t0, 'ms', ev.filter((e) => e.type !== 'progress').map((e) => e.error ?? e.type));
await s.close();
