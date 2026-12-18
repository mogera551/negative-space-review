// 四巡目: B-034(a)(X) ディスパッチャーのタイムアウトを外すと、ヘッダーの来ない応答・無通信の本文で、待ちが終わらないか
// Node 内蔵の undici の既定のディスパッチャーを、同じクラスで headersTimeout: 0, bodyTimeout: 0 にして差し替える
import { load, startServer, record, sse } from './common.mjs';
const sym = Symbol.for('undici.globalDispatcher.1');
const warm = await startServer((req, res) => res.end('ok'));
await (await fetch(warm.url)).text();
await warm.close();
const Agent = globalThis[sym].constructor;
globalThis[sym] = new Agent({ headersTimeout: 0, bodyTimeout: 0 });
console.log('dispatcher replaced with', Agent.name, 'headersTimeout 0, bodyTimeout 0');
const res = {};
const servers = [];
for (const n of ['X', 'Y', 'Z']) {
  const mod = await load(n);
  const sa = await startServer(() => {});
  const sb = await startServer((req, res) => sse(res));
  servers.push(sa, sb);
  const a = mod.createEventStream(sa.url, { retryMs: 600000 });
  const b = mod.createEventStream(sb.url, { retryMs: 600000 });
  res[n] = { a, b, la: record(a), lb: record(b) };
}
setTimeout(async () => {
  for (const [n, r] of Object.entries(res)) {
    console.log(`${n} after 310s noHeaders: rs=${r.a.readyState} log=${r.la.join(' | ') || '(none)'}`);
    console.log(`${n} after 310s silentBody: rs=${r.b.readyState} log=${r.lb.join(' | ') || '(none)'}`);
    r.a.close();
    r.b.close();
  }
  for (const s of servers) await s.close();
  process.exit(0);
}, 310000);
