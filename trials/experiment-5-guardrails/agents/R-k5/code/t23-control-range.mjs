// F-01 の対象の文字の範囲を確かめる: U+0001〜U+001F(LF/CR を除く)と U+007F を 1 文字ずつ id に入れ、
// 再接続の要求がサーバーに届くかを見る。タブ(U+0009)は undici が許すはず。
import { serve, sleep, createEventStream } from './util.mjs';
const srv = await serve((req, res) => {
  const cp = Number(new URL(req.url, 'http://x').searchParams.get('cp'));
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.end(req.headers['last-event-id'] === undefined ? `id: a${String.fromCharCode(cp)}b\ndata: x\n\n` : '');
});
const broken = [], ok = [];
for (const cp of [...Array(0x20).keys()].slice(1).concat([0x7f])) {
  if (cp === 0x0a || cp === 0x0d) continue;
  const before = srv.requests.length;
  const s = createEventStream(`${srv.base}/?cp=${cp}`, { retryMs: 5 });
  let netErr = false;
  s.on('error', (e) => { if (e.kind === 'network') netErr = true; });
  for (let i = 0; i < 40 && srv.requests.length < before + 2 && !netErr; i++) await sleep(5);
  s.close();
  (netErr ? broken : ok).push('U+' + cp.toString(16).padStart(4, '0').toUpperCase());
}
console.log('reconnect fails (network):', broken.join(' '));
console.log('reconnect works:', ok.join(' '));
await srv.stop();
