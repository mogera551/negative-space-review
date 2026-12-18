// V-14 / N-27 / C-06 / C-07 / N-15: 1 つ目のリスナーで閉じたあと、同じ配信の 2 つ目以降のリスナーが呼ばれるか。
// 対照: 1 つ目のリスナーで close() を呼ばない場合。
import { createEventStream, startServer, sse, sleep } from './lib.mjs';

const srv = await startServer((req, res) => {
  if (req.url === '/ok') { sse(res); res.write('data: a\n\ndata: b\n\n'); }
  else if (req.url === '/eof') { sse(res); res.end(); }
});

async function openCase(doClose) {
  const s = createEventStream(`${srv.base}/ok`, { retryMs: 50 });
  const seen = [];
  s.on('open', () => { seen.push(`L1:${s.readyState}`); if (doClose) s.close(); });
  s.on('open', () => seen.push(`L2:${s.readyState}`));
  s.on('message', (m) => seen.push(`msg:${m.data}:${s.readyState}`));
  s.on('close', () => seen.push('close'));
  await sleep(200); s.close(); await sleep(10);
  return seen.join(' ');
}
console.log('V-14 open, L1 で close():', await openCase(true));
console.log('V-14 対照(close なし):   ', await openCase(false));

async function msgCase(doClose) {
  const s = createEventStream(`${srv.base}/ok`, { retryMs: 50 });
  const seen = [];
  s.on('message', (m) => { seen.push(`L1:${m.data}:${s.readyState}`); if (doClose) s.close(); });
  s.on('message', (m) => seen.push(`L2:${m.data}:${s.readyState}`));
  await sleep(200); s.close(); await sleep(10);
  return seen.join(' ');
}
console.log('C-06 message, L1 で close():', await msgCase(true));
console.log('C-06 対照:                 ', await msgCase(false));

async function errCase(mode) {
  const ac = new AbortController();
  const s = createEventStream(`${srv.base}/eof`, { retryMs: 50, signal: ac.signal });
  const seen = [];
  s.on('error', (e) => {
    seen.push(`L1:${e.kind}:${s.readyState}`);
    if (mode === 'close') s.close();
    if (mode === 'abort') ac.abort();
  });
  s.on('error', (e) => seen.push(`L2:${e.kind}:${s.readyState}`));
  s.on('close', () => seen.push('close'));
  await sleep(30); s.close(); await sleep(10);
  return seen.join(' ');
}
console.log('C-07 error(再接続), L1 で close():', await errCase('close'));
console.log('N-15 error(再接続), L1 で abort():', await errCase('abort'));
console.log('C-07 対照(何もしない):            ', await errCase('none'));
await srv.close();
