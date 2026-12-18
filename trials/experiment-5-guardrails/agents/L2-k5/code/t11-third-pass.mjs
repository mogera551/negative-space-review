// 三巡目: 読んだだけだった行の抜き取りと、実装から気付いた問い(X-05〜X-07)。
import { createEventStream, startServer, sse, sleep, record } from './lib.mjs';
import { EventStreamParser } from '../target/dist/parser.js';

let last = null;
const srv = await startServer((req, res) => {
  last = req.headers;
  if (req.url === '/latin1') { res.writeHead(200, { 'content-type': 'text/event-stream; charset=latin1' }); res.end(Buffer.from('data: \u00e9\n\n', 'utf8')); return; }
  if (req.url === '/nbsp') { res.writeHead(200, { 'content-type': '\u00a0text/event-stream' }); res.end(); return; }
  if (req.url === '/events') { sse(res); res.write('event: close\ndata: c\n\nevent: open\ndata: o\n\nevent: error\ndata: e\n\n'); return; }
  if (req.url === '/eof') { sse(res); res.end(); return; }
  if (req.url === '/emptyid') { sse(res); res.end('id\ndata: x\n\n'); return; }
  sse(res); res.write('data: a\n\ndata: b\n\n');
});
const T = (label, f) => { try { console.log(label, '→', f()); } catch (e) { console.log(label, '→', e?.name ?? typeof e, String(e?.message ?? e).slice(0, 90)); } };

// 生成時(S-04, S-05, S-08, S-16, S-17, S-20〜S-26, S-29, F-58〜F-60)
const ok = (u, o) => { const s = createEventStream(u, o); s.close(); return '受理'; };
const ab = AbortSignal.abort();
T('S-04 ws:', () => ok('ws://127.0.0.1/'));
T('S-04 file:', () => ok('file:///etc/passwd'));
T('S-04 data:', () => ok('data:text/event-stream,x'));
T('S-05 URL(ftp:)', () => ok(new URL('ftp://127.0.0.1/')));
T('S-08 空白入りの名前', () => ok(srv.base, { headers: { 'a b': 'x' } }));
T('S-16 Map', () => ok(srv.base, { headers: new Map([['x-m', '1']]) }));
T('S-17 Symbol キー', () => ok(srv.base, { headers: { [Symbol('s')]: 'x' } }));
T('S-17 継承したプロパティ', () => ok(srv.base, { headers: Object.create({ 'x-inh': '1' }) }));
for (const v of [NaN, -1, 1.5, Infinity, '3000', 3000n, new Number(3000)]) T(`S-20〜26 retryMs ${typeof v === 'bigint' ? '3000n' : typeof v === 'object' ? 'new Number' : JSON.stringify(v) ?? String(v)}`, () => ok(srv.base, { retryMs: v }));
T('S-29 options null', () => ok(srv.base, null));
T('F-58 不正 url + 中止済み signal', () => ok('nope', { signal: ab }));
T('F-59 不正 headers + 不正 signal', () => ok(srv.base, { headers: { 'a b': '1' }, signal: 1 }));
T('F-60 中止済み signal + 不正 retryMs', () => ok(srv.base, { signal: ab, retryMs: -1 }));
T('F-37 on の連鎖', () => createEventStream(srv.base, { signal: ab }).on('open', () => {}).on('close', () => {}));
T('S-52 type Message', () => createEventStream(srv.base, { signal: ab }).on('Message', () => {}));
T('S-53 handleEvent', () => createEventStream(srv.base, { signal: ab }).on('message', { handleEvent() {} }));

// N-09 中止済み signal: 'close' は戻ったあと
{
  const s = createEventStream(srv.base, { signal: AbortSignal.abort() });
  let got = false; s.on('close', () => { got = true; });
  const sync = got; await sleep(5);
  console.log('N-09 中止済み signal: 戻った時点の close=', sync, ' 後=', got, ' readyState=', s.readyState, ' 届いた要求なし=', last === null);
}

// F-65 / X-06 1 つの signal を 12 本で共有して中止
{
  const warnings = []; process.on('warning', (w) => warnings.push(w.message.slice(0, 80)));
  const ac = new AbortController();
  const ss = Array.from({ length: 12 }, () => createEventStream(srv.base, { signal: ac.signal }));
  const closes = ss.map(() => 0); ss.forEach((s, i) => s.on('close', () => closes[i]++));
  await sleep(100); ac.abort(); await sleep(20);
  console.log('F-65/X-06 共有 signal 12 本:', `closed=${ss.filter((s) => s.readyState === 'closed').length} close回数=${closes.join('')} warnings=${JSON.stringify(warnings)}`);
}

// N-12 signal の中止と close() を同じ周回で / N-23 CLOSED 後の中止 / C-24 利用者の abort リスナーが先
{
  const ac = new AbortController();
  const s = createEventStream(srv.base, { signal: ac.signal });
  ac.signal.addEventListener('abort', () => {}); // 部品のあと
  let n = 0; s.on('close', () => n++);
  await sleep(50); s.close(); ac.abort(); await sleep(10);
  console.log('N-12 close() と abort を同じ周回:', `close 回数=${n}`);
  const ac2 = new AbortController(); const seen = [];
  ac2.signal.addEventListener('abort', () => seen.push(`利用者:${s2.readyState}`));
  var s2 = createEventStream(srv.base, { signal: ac2.signal });
  s2.on('close', () => seen.push('close')); s2.on('error', () => seen.push('error'));
  await sleep(50); ac2.abort(); await sleep(10);
  console.log('C-24 利用者の abort リスナーが先:', seen.join(' '));
  const ac3 = new AbortController(); const s3 = createEventStream(srv.base, { signal: ac3.signal });
  let n3 = 0; s3.on('close', () => n3++); s3.on('error', () => n3 += 100);
  await sleep(50); s3.close(); await sleep(5); ac3.abort(); await sleep(10);
  console.log('N-23 CLOSED 後の中止:', `close 回数=${n3}`);
}

// C-11 / C-29 / C-30 / C-20 / V-20 / N-13 / N-17 / N-14 / S-49 / S-50
{
  const s = createEventStream(`${srv.base}/`);
  const seen = [];
  const self = () => { seen.push('self'); s.on('message', self); };
  s.on('message', self); // C-29
  s.on('open', () => s.on('message', (m) => seen.push(`C30:${m.data}`))); // C-30
  s.on('close', () => { seen.push('close1'); s.on('close', () => seen.push('close-g')); }); // C-11
  await sleep(100); s.close(); await sleep(10);
  console.log('C-29/C-30/C-11:', seen.join(' '));
}
{
  const caught = []; process.on('uncaughtException', (e) => caught.push(e));
  const s = createEventStream(`${srv.base}/eof`, { retryMs: 100000 });
  const errs = [];
  s.on('error', (e) => { errs.push(e); e.kind = 'changed'; throw 'str-thrown'; });
  s.on('error', (e) => errs.push(e));
  await sleep(80); s.close(); await sleep(10);
  console.log('C-20/V-20:', `同じ err=${errs[0] === errs[1]} 2つ目が見た kind=${errs[1]?.kind} uncaught=${JSON.stringify(caught)}`);
}
{
  const s = createEventStream(`${srv.base}/eof`, { retryMs: 20 }); // N-13: error リスナーなし
  let opens = 0; s.on('open', () => opens++);
  await sleep(100); s.close();
  console.log('N-13 error リスナーなしで再接続を続ける: open 回数=', opens);
}
{
  const s = createEventStream(`${srv.base}/events`); const log = record(s);
  await sleep(80); const st = s.readyState; s.close(); await sleep(5);
  console.log('N-17/P-20 型 close/open/error:', log.join(' '), ' 途中の readyState=', st);
}
{
  const s = createEventStream(`${srv.base}/emptyid`, { retryMs: 20, headers: { 'Last-Event-ID': 'user' } });
  const ids = []; const msgs = []; s.on('message', (m) => msgs.push('id' in m));
  const heads = []; s.on('open', () => heads.push(last['last-event-id'] ?? '(なし)'));
  await sleep(60); s.close(); await sleep(5);
  console.log('N-14/S-42 サーバーの「id」で空にしたあと: 各要求の Last-Event-ID=', heads.join(','), ' message に id あり=', msgs.join(','));
}
{
  const s = createEventStream(`${srv.base}/latin1`, { retryMs: 100000 });
  const m = await new Promise((r) => s.on('message', r)); s.close();
  console.log('S-49 charset=latin1 でも UTF-8:', JSON.stringify(m.data));
  const n = createEventStream(`${srv.base}/nbsp`); const log = record(n); await sleep(50);
  console.log('S-50 NBSP 付き Content-Type:', log.join(' '));
}
// 解析器(V-08〜V-10, S-30, S-32〜S-35, S-41, S-46, S-47)
{
  const p = new EventStreamParser('');
  const out = p.feed(new TextEncoder().encode('id: 1\ndata: a\n\ndata: b\n\nevent: x\n\ndata: c\n\nretry: -1\nretry: 5 \nretry: \nretry: \uff15\nretry:  1\nid: a\u0000b\ndata: d\n\nData: e\ndata : f\n\n'));
  console.log('解析器 V-08/V-09/V-10/S-30/S-32〜S-35/S-41/S-46/S-47:', JSON.stringify(out));
}
// X-05: 例外とエラーのメッセージに資格情報が載るか / X-07: close を取り出して呼べるか
{
  T('X-05 不正 URL の例外', () => ok('http://user:secret@[bad/'));
  const s = createEventStream('http://user:secret@127.0.0.1:9/', { retryMs: 100000 });
  const e = await new Promise((r) => s.on('error', r)); s.close();
  console.log('X-05 network の err: message=', e.message, '/ cause.message=', String(e.cause?.message).slice(0, 100));
  const s2 = createEventStream(srv.base);
  const { close } = s2;
  T('X-07 取り出した close() を呼ぶ', () => { close(); return s2.readyState; });
  T('X-07 対照 s2.close()', () => { s2.close(); return s2.readyState; });
}
await sleep(20);
await srv.close();
process.exit(0);
