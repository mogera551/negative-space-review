// V-04 / V-05 / V-06(X) / S-43 / S-39 / V-25 / N-08 / C-12 前段 / 根拠ありの抜き取り(W-02, W-16, N-03, N-11, C-18, C-31, V-01, S-19, S-36)
import { createEventStream, startServer, sse, sleep, record } from './lib.mjs';
import { EventStreamParser } from '../target/dist/parser.js';

const scripts = new Map(); // path -> (n) => body
let reqLog = [];
const srv = await startServer((req, res, n) => {
  const path = req.url.split('?')[0];
  reqLog.push({ path, lei: req.headers['last-event-id'], hasLei: 'last-event-id' in req.headers });
  const h = scripts.get(path);
  if (h) return h(req, res, n);
  res.writeHead(404); res.end();
});
const take = () => { const r = reqLog; reqLog = []; return r; };

// V-04 / V-05: 利用者の初期値があり、id のないブロックが来たとき
scripts.set('/v04', (req, res) => { sse(res); res.end('data: a\n\n'); });
{
  const s = createEventStream(`${srv.base}/v04`, { retryMs: 30, headers: { 'Last-Event-ID': 'init' } });
  const msgs = []; s.on('message', (m) => msgs.push(m));
  await sleep(50); s.close(); await sleep(5);
  const r = take();
  console.log('V-04/V-05 message:', JSON.stringify(msgs[0]), ' 要求の Last-Event-ID:', r.map((x) => x.lei).join(','));
}

// V-06 / X: message.id で受け取った非 ASCII の id を、次の生成で渡して再開できるか
scripts.set('/v06', (req, res) => { sse(res); res.write('id: 日本\ndata: a\n\n'); });
{
  const s = createEventStream(`${srv.base}/v06`, { retryMs: 30 });
  const got = await new Promise((r) => s.on('message', r)); s.close();
  console.log('V-06 受け取った message.id:', got.id, ' 1 本目の要求で届いた Last-Event-ID:', take().map((x) => x.lei));
  try { createEventStream(`${srv.base}/v06`, { headers: { 'Last-Event-ID': got.id } }); console.log('  そのまま渡す: 生成できた'); }
  catch (e) { console.log('  そのまま渡す:', e.name, e.message); }
  // 受信時の Last-Event-ID と同じ latin1 表現を渡す
  const latin1 = Buffer.from(got.id, 'utf8').toString('latin1');
  const s2 = createEventStream(`${srv.base}/v06`, { headers: { 'Last-Event-ID': latin1 } });
  await sleep(50); s2.close(); await sleep(5);
  const sent = take()[0].lei;
  console.log('  latin1 表現を渡す: サーバーが受けた値(latin1 で読んだもの)=', JSON.stringify(sent), ' UTF-8 で読み直すと=', Buffer.from(sent, 'latin1').toString('utf8'), ' 期待=', got.id);
  // 対照: 再接続(部品の中)では正しく送る
  scripts.set('/v06b', (req, res, n) => { sse(res); res.end(n % 2 ? 'id: 日本\ndata: a\n\n' : ''); });
  const s3 = createEventStream(`${srv.base}/v06b`, { retryMs: 20 });
  await sleep(60); s3.close(); await sleep(5);
  const r3 = take();
  console.log('  対照(部品の再接続): 2 本目の Last-Event-ID を UTF-8 で読むと=', r3[1] && Buffer.from(r3[1].lei, 'latin1').toString('utf8'));
}

// S-43: 空白だけの id
scripts.set('/s43', (req, res, n) => { sse(res); res.end('id:   \ndata: a\n\n'); });
{
  const s = createEventStream(`${srv.base}/s43`, { retryMs: 20 });
  const msgs = []; s.on('message', (m) => msgs.push(m));
  await sleep(40); s.close(); await sleep(5);
  const r = take();
  console.log('S-43 message.id=', JSON.stringify(msgs[0]?.id), ' 2 本目の要求: ヘッダーあり=', r[1]?.hasLei, ' 値=', JSON.stringify(r[1]?.lei));
}

// S-39 / P-14: 長い id(32KB)のあとの再接続
scripts.set('/s39', (req, res, n) => { sse(res); res.end(`id: ${'a'.repeat(32 * 1024)}\ndata: a\n\n`); });
{
  const s = createEventStream(`${srv.base}/s39`, { retryMs: 20 });
  const log = record(s);
  await sleep(150); s.close(); await sleep(5);
  console.log('S-39 events:', log.map((x) => x.replace(/"id":"a+"/, '"id":"a…"')).join(' '), ' 届いた要求=', take().length);
}

// V-25: 空行のないまま終わったブロックの retry
scripts.set('/v25', (req, res, n) => { sse(res); res.end(n === 1 || n % 100 === 1 ? 'retry: 300\ndata: x' : ''); });
{
  const s = createEventStream(`${srv.base}/v25`, { retryMs: 20 });
  await sleep(150);
  console.log('V-25 150ms で届いた要求の数(retry 300 が効いていれば 1):', take().length);
  s.close();
}

// N-08: 5xx の本文が終わらないまま、再接続間隔 0 で次の要求
{
  let open = 0, maxOpen = 0;
  scripts.set('/n08', (req, res) => {
    open++; maxOpen = Math.max(maxOpen, open);
    res.on('close', () => open--);
    res.writeHead(503, { 'content-type': 'text/plain' }); res.write('busy...');
  });
  const s = createEventStream(`${srv.base}/n08`, { retryMs: 0 });
  await sleep(300); s.close(); await sleep(50);
  console.log('N-08 503+終わらない本文, retryMs 0: 要求数=', take().length, ' サーバー側で同時に開いていた応答の最大=', maxOpen);
  maxOpen = 0; open = 0;
  const s2 = createEventStream(`${srv.base}/n08`, { retryMs: 50 });
  await sleep(300); s2.close(); await sleep(50);
  console.log('N-08 対照 retryMs 50: 要求数=', take().length, ' 同時最大=', maxOpen);
}

// 抜き取り: W-02(404 で閉じる)、N-03(close 後に 404)、C-18、C-31
scripts.set('/404', (req, res) => { res.writeHead(404); res.end(); });
{
  const s = createEventStream(`${srv.base}/404`, { retryMs: 20 });
  const fn = () => order.push(`fn@${s.readyState}`); const order = [];
  s.on('error', (e) => { order.push(`error:${e.status}@${s.readyState}`); s.close(); }); // C-18
  s.on('error', fn); s.on('close', fn); // C-31
  s.on('close', () => order.push('close'));
  await sleep(100);
  console.log('W-02/C-18/C-31:', order.join(' '), ' 要求数=', take().length);
}
scripts.set('/slow404', (req, res) => { setTimeout(() => { res.writeHead(404); res.end(); }, 50); });
{
  const s = createEventStream(`${srv.base}/slow404`, { retryMs: 20 });
  const log = record(s);
  await sleep(10); s.close(); await sleep(100);
  console.log('N-03 close 後に 404:', log.join(' '));
}
// W-16 / N-11: C-WAIT で close()、'close' の中で close()
scripts.set('/eof', (req, res) => { sse(res); res.end(); });
{
  const s = createEventStream(`${srv.base}/eof`, { retryMs: 100 });
  const log = record(s);
  s.on('close', () => s.close());
  await new Promise((r) => s.on('error', r));
  await sleep(5); const st = s.readyState; s.close();
  await sleep(250);
  console.log('W-16/N-11 C-WAIT(', st, ')で close():', log.join(' '), ' 要求数=', take().length);
}
// V-01 / S-36 / S-19(解析器を直接と生成時)
{
  const p = new EventStreamParser('');
  const items = p.feed(new TextEncoder().encode('retry: 2147483648\nretry: 007\nretry: 1e3\nretry: 99999999999999999999999999999999999999\n'));
  console.log('S-36/S-38/S-31/S-37 解析器:', JSON.stringify(items));
  for (const v of [2147483647, 2147483648]) {
    try { createEventStream(`${srv.base}/eof`, { retryMs: v }).close(); console.log(`S-19 retryMs ${v}: 受け付けた`); } catch (e) { console.log(`S-19 retryMs ${v}:`, e.name); }
  }
  scripts.set('/v01', (req, res, n) => { sse(res); res.end(n === 1 || reqLog.length === 0 ? 'retry: 40\n\n' : ''); });
  take();
  const s = createEventStream(`${srv.base}/v01`, { retryMs: 5000 });
  const t0 = Date.now(); const times = [];
  s.on('open', () => times.push(Date.now() - t0));
  await sleep(200); s.close();
  console.log('V-01/S-60 retry 40 を受けたあとの open の時刻(ms):', times.join(','));
}
await sleep(50);
await srv.close();
