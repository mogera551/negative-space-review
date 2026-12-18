// 四巡目の切り分け: (1) N-20/W-17 の警告(t13 では grep で行を消してしまった)、
// (2) X-07: signal を渡さないラッパーで OPEN 中に close() したあと、サーバーが送り続けても接続が残るか(2 秒)、
// (3) W-21: 同じラッパーで応答前に close() したとき、応答の本文を捨てて接続を閉じるか(1 本ずつ数える)。
import { createEventStream, startServer, sse, sleep } from './lib.mjs';
let open = 0; let k = 0;
const srv = await startServer((req, res) => {
  if (req.url === '/huge') { k++; sse(res); res.end(k === 1 ? 'retry: 99999999999\n\n' : ''); return; }
  if (req.url === '/eof') { sse(res); res.end(); return; }
  open++; res.on('close', () => open--);
  sse(res); res.write('data: h\n\n');
  const t = setInterval(() => res.write(': ping\n'), 100); res.on('close', () => clearInterval(t));
});
const warns = []; process.on('warning', (w) => warns.push(w.name));
{ const s = createEventStream(`${srv.base}/huge`, { retryMs: 10 }); await sleep(150); console.log(`N-20/S-36 巨大な retry の後 150ms の要求数=${k} readyState=${s.readyState}`); s.close(); }
{ const s = createEventStream(`${srv.base}/eof`, { retryMs: 2147483647 }); await new Promise((x) => s.on('error', x)); await sleep(50); console.log(`W-17 2147483647ms 待ち中 readyState=${s.readyState}`); s.close(); }
console.log('N-20/W-17 TimeoutOverflowWarning などの警告:', JSON.stringify(warns.filter((w) => !w.startsWith('MaxListeners'))));

const real = globalThis.fetch;
const noSignal = (u, init) => real(u, { method: init.method, headers: init.headers, redirect: init.redirect });
for (const [label, f] of [['対照: 素の fetch', real], ['signal を渡さないラッパー', noSignal]]) {
  globalThis.fetch = f;
  const s = createEventStream(`${srv.base}/hold`, { retryMs: 100000 });
  await new Promise((x) => s.on('message', x));
  s.close(); await sleep(2000);
  console.log(`X-07 ${label}: OPEN で close() して 2 秒後、サーバー側で開いている接続=${open} readyState=${s.readyState}`);
  globalThis.fetch = real; srv.reqs.length = 0;
  // 後片付け: 残った接続を数え直すため、サーバー側から全部切る
  await sleep(10);
}
open = 0;
await srv.close();
const srv2 = await startServer((req, res) => { open++; res.on('close', () => open--); sse(res); res.write('data: h\n\n'); });
for (const [label, f] of [['対照: 素の fetch', real], ['signal を渡さないラッパー', noSignal]]) {
  globalThis.fetch = f;
  const s = createEventStream(`${srv2.base}/hold`, { retryMs: 100000 });
  s.close(); await sleep(500);
  console.log(`W-21 ${label}: 応答前に close() して 500ms 後、開いている接続=${open}`);
  globalThis.fetch = real;
}
await srv2.close();
process.exit(0);
