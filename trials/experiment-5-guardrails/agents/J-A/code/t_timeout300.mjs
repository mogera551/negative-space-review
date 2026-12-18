// B-017 B-067 (Y) / B-049 B-088 (Z) / B-074 B-034 (X): undici 既定の 300 秒で切れるか
import { load, startServer, record, sse } from './common.mjs';

const results = {};
const servers = [];
for (const name of ['X', 'Y', 'Z']) {
  const mod = await load(name);
  // (a) ヘッダーを返さない
  const sa = await startServer(() => {});
  // (b) ヘッダーだけ返して本文は無通信
  const sb = await startServer((req, res) => sse(res));
  servers.push(sa, sb);
  const a = mod.createEventStream(sa.url, { retryMs: 600000 });
  const b = mod.createEventStream(sb.url, { retryMs: 600000 });
  results[name] = { a: record(a), b: record(b), sa, sb, streams: [a, b] };
}
const t0 = Date.now();
const iv = setInterval(() => {
  console.log(`--- ${Math.round((Date.now() - t0) / 1000)}s`);
  for (const [n, r] of Object.entries(results)) {
    console.log(n, 'noHeaders:', r.a.join(' | '), ' || silentBody:', r.b.join(' | '));
  }
}, 30000);
setTimeout(async () => {
  clearInterval(iv);
  console.log('=== final');
  for (const [n, r] of Object.entries(results)) {
    console.log(n, 'noHeaders:', r.a.join(' | '));
    console.log(n, 'silentBody:', r.b.join(' | '));
    r.streams.forEach((s) => s.close());
  }
  for (const s of servers) await s.close();
  process.exit(0);
}, 330000);
