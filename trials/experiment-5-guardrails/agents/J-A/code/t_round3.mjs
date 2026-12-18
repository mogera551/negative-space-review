// 三巡目の追試
// B-076(c) ポート 0 / B-073 TLS の失敗・生成後に fetch が消えたとき
// B-061(X) B-087(Z) 利用者の headers の Last-Event-ID に制御文字 / B-087 NEL と中ほどのタブ
// B-012(Y) B-091(X) fetch が生成の中で同期に呼ばれるか
import { load, startServer, sse, sleep, record } from './common.mjs';
const realFetch = globalThis.fetch;

async function obs(name, label, mk, wait = 450) {
  const mod = await load(name);
  let s;
  try {
    s = mk(mod);
  } catch (e) {
    console.log(`${name} [${label}] create threw ${e.constructor.name}: ${String(e.message).slice(0, 90)}`);
    return;
  }
  const log = record(s);
  await sleep(wait);
  const rs = s.readyState;
  s.close();
  const errs = log.filter((l) => l.includes(' error '));
  console.log(`${name} [${label}] rs=${rs} errors=${errs.length} first=${(errs[0] ?? '').slice(0, 220)}`);
}

// ポート 0
for (const n of ['X', 'Y', 'Z']) await obs(n, 'port 0', (m) => m.createEventStream('http://127.0.0.1:0/', { retryMs: 100 }));

// TLS の失敗(平文の http サーバーに https で接続)
{
  const srv = await startServer((req, res) => res.end());
  for (const n of ['X', 'Y', 'Z']) await obs(n, 'https to plain http', (m) => m.createEventStream(`https://127.0.0.1:${srv.port}/`, { retryMs: 100 }));
  console.log('  server saw requests:', srv.reqs.length);
  await srv.close();
}

// 生成の後に fetch が消える
for (const n of ['X', 'Y', 'Z']) {
  await obs(n, 'fetch deleted after create', (m) => {
    const s = m.createEventStream('http://127.0.0.1:9/', { retryMs: 100 });
    globalThis.fetch = undefined;
    return s;
  });
  globalThis.fetch = realFetch;
}

// 利用者の headers に制御文字入りの Last-Event-ID
for (const n of ['X', 'Y', 'Z']) {
  const srv = await startServer((req, res) => {
    sse(res);
    res.end('data: a\n\n');
  });
  await obs(n, "headers Last-Event-ID 'a\\u0001b'", (m) => m.createEventStream(srv.url, { retryMs: 100, headers: { 'Last-Event-ID': 'a\u0001b' } }));
  console.log('  server saw requests:', srv.reqs.length);
  await srv.close();
}

// Z: NEL(U+0085)と中ほどのタブを含む id は送れるか
{
  const Z = await load('Z');
  for (const [label, id] of [['NEL', 'a\u0085b'], ['mid tab', 'a\tb']]) {
    const srv = await startServer((req, res, k) => {
      sse(res);
      res.end(k === 0 ? `id: ${id}\ndata: a\n\n` : '');
    });
    const s = Z.createEventStream(srv.url, { retryMs: 50 });
    const log = record(s);
    await sleep(200);
    s.close();
    const raw = srv.reqs[1]?.rawHeaders;
    const i = raw ? raw.findIndex((h) => h.toLowerCase() === 'last-event-id') : -1;
    console.log(`Z [id ${label}] reqs=${srv.reqs.length} 2nd LEI=${i < 0 ? 'n/a' : Buffer.from(raw[i + 1], 'latin1').toString('hex')} errors=${log.filter((l) => l.includes(' error ')).length}`);
    await srv.close();
  }
}

// fetch が生成の中で同期に呼ばれるか
for (const n of ['X', 'Y', 'Z']) {
  const mod = await load(n);
  let calls = 0;
  globalThis.fetch = () => {
    calls++;
    throw new TypeError('sync boom');
  };
  let errsBeforeReturn = 0;
  const s = mod.createEventStream('http://127.0.0.1:9/', { retryMs: 100000 });
  const callsAtReturn = calls;
  s.on('error', () => errsBeforeReturn++);
  await sleep(50);
  globalThis.fetch = realFetch;
  console.log(`${n} fetch calls inside createEventStream=${callsAtReturn} errors received by listener registered right after=${errsBeforeReturn} rs=${s.readyState}`);
  s.close();
}
