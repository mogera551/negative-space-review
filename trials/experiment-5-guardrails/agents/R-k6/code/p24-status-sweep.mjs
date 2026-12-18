// ステータス 200〜599 をすべて試し、SPEC.md 3 章の表どおりに分類されるか
import { startServer, createEventStream } from './lib.mjs';

const server = await startServer((req, res) => {
  const status = Number(req.url.slice(1));
  if (status === 200) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: x\n\n'); return; }
  res.writeHead(status, { 'content-type': 'text/event-stream' });
  res.end();
});
const base = server.url.replace(/\/events$/, '');
const RETRY = new Set([408, 429, 500, 502, 503, 504]);
const wrong = [];
const counts = { open: 0, retry: 0, fatal: 0 };
for (let st = 200; st <= 599; st++) {
  const s = createEventStream(`${base}/${st}`, { retryMs: 60_000 });
  const first = await new Promise((r) => {
    s.on('open', () => r('open'));
    s.on('error', (e) => r(e.willReconnect ? `retry:${e.code}:${e.status}` : `fatal:${e.code}:${e.status}`));
  });
  s.close();
  const expected = st === 200 ? 'open' : RETRY.has(st) ? `retry:http_status:${st}` : `fatal:http_status:${st}`;
  counts[first.split(':')[0]]++;
  if (first !== expected) wrong.push(`${st}: got ${first}, expected ${expected}`);
}
console.log('counts', JSON.stringify(counts), 'mismatches', wrong.length, wrong.slice(0, 10));
await server.close();
