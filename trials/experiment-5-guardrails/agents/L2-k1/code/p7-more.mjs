// 残りの行。case 名を引数で選ぶ。
import { server, queue, record, withTimeout, sleep } from './h.mjs';
const c = process.argv[2];
const out = {};
const statusCase = async (handler, opts = {}) => {
  const srv = await server(handler);
  const q = queue({ endpoint: (opts.https ? srv.url.replace('http:', 'https:') : srv.url), retries: opts.retries ?? 1, concurrency: opts.concurrency ?? 2 }, { idle: 300, delay: () => 30 });
  const ev = record(q);
  if (opts.setup) opts.setup(q, ev);
  q.add({ name: 'a', data: new Uint8Array(opts.size ?? 10) });
  if (opts.second) q.add({ name: 'b', data: new Uint8Array(10) });
  out.onIdle = await withTimeout(q.onIdle(), 3000);
  await sleep(50);
  out.requests = srv.log.map((r) => ({ t: r.t - srv.log[0].t, tClose: r.tClose ? r.tClose - srv.log[0].t : null }));
  out.events = ev.filter((e) => e[0] !== 'progress' || opts.withProgress);
  srv.close();
};
if (c === 'W-03tls') await statusCase(() => {}, { https: true }); // http サーバーに https で繋ぐ → TLS の確立が返らない
if (c === 'P-14') await statusCase((req) => { req.resume(); req.on('end', () => req.socket.end('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\nHTTP/1.1 500 X\r\nContent-Length: 0\r\n\r\n')); });
if (c === 'F-50') await statusCase((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'content-length': 100 }); res.write('x'); setTimeout(() => req.socket.destroy(), 30); }); });
if (c === 'P-15') await statusCase((req, res) => { res.writeHead(408, { connection: 'close' }).end(); }, { retries: 1 });
if (c === 'P-16') await statusCase((req, res) => { req.resume(); req.on('end', () => res.writeHead(413).end()); }, { retries: 3 });
if (c === 'S-57') await statusCase((req, res) => { req.resume(); req.on('end', () => res.writeHead(425).end()); }, { retries: 1 });
if (c === 'S-55') await statusCase((req, res) => { req.resume(); req.on('end', () => res.writeHead(600).end()); }, { retries: 3 });
if (c === 'F-07') await statusCase((req, res) => { req.resume(); req.on('end', () => res.writeHead(304).end()); }, { retries: 3 });
if (c === 'W-23') await statusCase((req) => { req.resume(); }, { retries: 1 }); // 時間切れ後の送り直しの前に、古い接続は閉じているか
if (c === 'N-16') await statusCase((req, res) => { req.resume(); req.on('end', () => res.writeHead(req.url === '/a' && !out.seenA ? (out.seenA = 503) : 200).end()); }, { retries: 1, concurrency: 1, second: true });
if (c === 'V-14/C-12/C-14') {
  await statusCase((req, res) => { req.resume(); req.on('end', () => res.end()); }, {
    setup: (q, ev) => {
      const f = () => ev.push(['dup']);
      q.on('done', f); q.on('done', f);
      q.on('done', () => { ev.push(['first']); q.on('done', () => ev.push(['late'])); });
    },
    second: true, concurrency: 1,
  });
}
console.log(c, JSON.stringify(out));
process.exit();
