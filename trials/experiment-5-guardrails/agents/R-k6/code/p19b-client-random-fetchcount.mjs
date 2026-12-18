// p19 の「close 後のリクエスト」を、サーバー到着ではなく fetch の呼び出し回数で数え直した版
// クライアントの状態遷移のランダム検査。サーバーの振る舞いと close/abort のタイミングを乱数で選び、不変条件を確かめる
// 不変条件:
//  1. close イベントはちょうど 1 回(閉じた場合)、そのあと open/message/error は来ない(リスナーは各 1 つ)
//  2. open のとき readyState==='open'、再接続する error のとき 'connecting'、willReconnect:false の error のとき 'closed'
//  3. willReconnect:false の error の直後は close
//  4. 未処理の reject がない
let fetchCalls = 0; const realFetch = globalThis.fetch; globalThis.fetch = (...a) => { fetchCalls++; return realFetch(...a); };
import { startServer, createEventStream, sleep } from './lib.mjs';

const unhandled = [];
process.on('unhandledRejection', (e) => unhandled.push(String(e)));
let seed = Number(process.argv[2] ?? 7);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const behaviors = [
  (res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('id: a\ndata: 1\n\n'); },
  (res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: 2\n\nretry: 5\n\n'); setTimeout(() => res.socket?.destroy(), 3); },
  (res) => { res.writeHead(503).end(); },
  (res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.flushHeaders(); /* 開いたまま */ },
  (res) => { res.socket?.destroy(); },
  (res) => { res.writeHead(404).end(); },
  (res) => { res.writeHead(200, { 'content-type': 'text/plain' }).end('x'); },
  (_res) => { /* 応答しない */ },
];

let violations = 0;
const N = Number(process.argv[3] ?? 150);
for (let n = 0; n < N; n++) {
  const plan = Array.from({ length: 6 }, () => pick(behaviors.slice(0, 5).concat(rnd() < 0.15 ? behaviors.slice(5) : [])));
  const server = await startServer(plan.map((b) => (_q, res) => b(res)));
  const ac = new AbortController();
  const useSignal = rnd() < 0.5;
  const s = createEventStream(server.url, { retryMs: 3, ...(useSignal ? { signal: ac.signal } : {}) });
  const log = [];
  const bad = (msg) => { violations++; if (violations <= 8) console.log(`case ${n}: ${msg}; log=${JSON.stringify(log)}`); };
  let closed = false;
  s.on('open', () => { if (closed) bad('open after close'); if (s.readyState !== 'open') bad('open but readyState ' + s.readyState); log.push('open'); });
  s.on('message', () => { if (closed) bad('message after close'); log.push('msg'); });
  s.on('error', (e) => {
    if (closed) bad('error after close');
    log.push(`err:${e.code}:${e.willReconnect}`);
    if (e.willReconnect && s.readyState !== 'connecting') bad('reconnect error but readyState ' + s.readyState);
    if (!e.willReconnect && s.readyState !== 'closed') bad('fatal error but readyState ' + s.readyState);
  });
  s.on('close', () => { if (closed) bad('close twice'); closed = true; log.push('close'); });
  const wait = Math.floor(rnd() * 60);
  await sleep(wait);
  if (rnd() < 0.5) (useSignal ? ac.abort() : s.close());
  else s.close();
  if (!closed) bad('close() did not emit close synchronously');
  const reqsAtClose = server.reqs.length; const fetchAtClose = fetchCalls;
  await sleep(20);
  if (fetchCalls !== fetchAtClose) bad(`fetch called after close (${fetchAtClose} -> ${fetchCalls})`);
  for (let i = 0; i < log.length; i++) if (log[i].endsWith(':false') && log[i + 1] !== 'close') bad('fatal error not followed by close');
  await server.close();
}
console.log(`cases=${N} violations=${violations} unhandledRejections=${unhandled.length}`, unhandled.slice(0, 3));
