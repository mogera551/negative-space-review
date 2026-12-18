// 生成は通るが fetch が必ず拒む入力: B-018 B-019(X) B-029 B-073 B-079(Y) B-076 B-083 B-031(Z) / Z の 407: B-090 / リダイレクトループ
import http from 'node:http';
import { load, startServer, sleep, record } from './common.mjs';

async function run(name, label, mkUrl, headers, srvHandler, wait = 450) {
  const mod = await load(name);
  const srv = await startServer(srvHandler ?? ((req, res) => res.end()));
  let s;
  try {
    s = mod.createEventStream(mkUrl(srv), { retryMs: 100, headers });
  } catch (e) {
    console.log(`${name} [${label}] create threw ${e.constructor.name}: ${e.message.slice(0, 100)}`);
    await srv.close();
    return;
  }
  const log = record(s);
  await sleep(wait);
  const rs = s.readyState;
  s.close();
  await srv.close();
  const errs = log.filter((l) => l.includes(' error '));
  console.log(`${name} [${label}] reqs=${srv.reqs.length} rs=${rs} errors=${errs.length} first=${(errs[0] ?? '').slice(0, 330)}`);
}
for (const n of ['X', 'Y', 'Z']) {
  await run(n, 'credentials', (s) => `http://user:secret@127.0.0.1:${s.port}/?access_token=TOKEN`);
  await run(n, 'port 6000', () => 'http://127.0.0.1:6000/');
  await run(n, 'transfer-encoding', (s) => s.url, { 'transfer-encoding': 'chunked' });
  await run(n, 'expect', (s) => s.url, { expect: '100-continue' });
  await run(n, 'connection: upgrade', (s) => s.url, { connection: 'upgrade' });
  await run(n, 'keep-alive', (s) => s.url, { 'keep-alive': 'timeout=5' });
  await run(n, 'upgrade', (s) => s.url, { upgrade: 'websocket' });
  await run(n, 'ctrl in user header', (s) => s.url, { 'x-test': 'a\u0001b' });
  await run(n, '407', (s) => s.url, undefined, (req, res) => {
    res.writeHead(407, { 'proxy-authenticate': 'Basic' });
    res.end();
  });
  await run(n, 'redirect loop', (s) => s.url, undefined, (req, res) => {
    res.writeHead(302, { location: '/' + Math.random() });
    res.end();
  }, 450);
}
