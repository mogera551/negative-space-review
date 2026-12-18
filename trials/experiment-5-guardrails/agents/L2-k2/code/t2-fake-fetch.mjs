// fetch を差し替えて確かめる: F-02、F-03/F-04、F-16、N-19、W-05/V-01、F-44、S-42
import { rec, short, sleep, out, createEventStream } from './h.mjs';
const realFetch = globalThis.fetch;
const unhandled = [];
process.on('unhandledRejection', (r) => unhandled.push(`${r?.name}: ${r?.message}`));
const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(`${e?.name ?? typeof e}: ${e?.message ?? String(e)}`));

function sseResponse(chunks, { keepOpen = false } = {}) {
  const enc = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream({
    start(c) { for (const ch of chunks) c.enqueue(typeof ch === 'string' ? enc.encode(ch) : ch); if (!keepOpen) c.close(); },
    cancel() { cancelled = true; },
  });
  const r = new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  r.wasCancelled = () => cancelled;
  return r;
}

// F-03/F-04: fetch が同期に投げる → 最初の 'error' は生成の中で出て、取りこぼすか
{
  let calls = 0;
  globalThis.fetch = () => { calls++; throw new TypeError('sync boom'); };
  const s = createEventStream('http://x.invalid/', { retryMs: 100 });
  const stateAfterCreate = s.readyState;
  const log = rec(s);
  await sleep(150);
  out('F-03', 'fetch calls during create =', calls === 0 ? 0 : 'see below', 'state after create', stateAfterCreate, 'events seen by listener registered right after create:', short(log));
  out('F-03', 'total fetch calls after 150ms', calls, '(errors seen', log.filter((e) => e.n === 'error').length, ')');
  s.close();
  // 対照: fetch が非同期に reject
  calls = 0;
  globalThis.fetch = () => { calls++; return Promise.reject(new TypeError('async boom')); };
  const s2 = createEventStream('http://x.invalid/', { retryMs: 100 });
  const l2 = rec(s2); await sleep(150);
  out('F-03', 'control(async reject): calls', calls, short(l2)); s2.close();
}
// F-03 の同期性: 生成の中で fetch が呼ばれるか
{
  let calledSync = false; let inCreate = true;
  globalThis.fetch = () => { calledSync = inCreate; return new Promise(() => {}); };
  const s = createEventStream('http://x.invalid/');
  inCreate = false;
  out('F-03', 'fetch called synchronously inside createEventStream =', calledSync);
  s.close();
}

// F-02: 生成の後に globalThis.fetch を差し替えると再接続はどちらを使うか
{
  const used = [];
  globalThis.fetch = async () => { used.push('A'); return sseResponse(['data: a\n\n']); };
  const s = createEventStream('http://x.invalid/', { retryMs: 30 });
  const log = rec(s);
  await sleep(10);
  globalThis.fetch = async () => { used.push('B'); return sseResponse(['data: b\n\n'], { keepOpen: true }); };
  await sleep(100);
  out('F-02', 'fetch used per connection', used.join(','), short(log));
  s.close();
}

// F-16: 200、正しい Content-Type、body が null
{
  unhandled.length = 0;
  globalThis.fetch = async () => new Response(null, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const s = createEventStream('http://x.invalid/', { retryMs: 30 });
  const log = rec(s);
  await sleep(200);
  out('F-16', 'events', short(log) || '(none)', 'state', s.readyState, 'unhandledRejection', JSON.stringify(unhandled));
  s.close();
}

// N-19: 後始末(reader.cancel)が同期に投げる(Response 互換の偽物)
{
  unhandled.length = 0;
  let readerCancelCalls = 0;
  const fake = {
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: {
      cancel() { throw new Error('body.cancel sync'); },
      getReader() {
        return {
          read: () => new Promise(() => {}),
          cancel() { readerCancelCalls++; throw new Error('reader.cancel sync'); },
        };
      },
    },
  };
  globalThis.fetch = async () => fake;
  const s = createEventStream('http://x.invalid/', { retryMs: 30 });
  const log = rec(s);
  await sleep(20);
  let threw = null;
  try { s.close(); } catch (e) { threw = e.message; }
  out('N-19', 'close() threw =', threw, 'state after close', s.readyState, 'events', short(log));
  let threw2 = null;
  try { s.close(); } catch (e) { threw2 = e.message; }
  out('N-19', 'second close() threw =', threw2, 'state', s.readyState, 'reader.cancel calls', readerCancelCalls);
  // 受け入れない応答(404)で body.cancel が同期に投げる
  const fake404 = { status: 404, headers: new Headers(), body: { cancel() { throw new Error('body.cancel sync 404'); } } };
  globalThis.fetch = async () => fake404;
  const s2 = createEventStream('http://x.invalid/', { retryMs: 30 });
  const l2 = rec(s2);
  await sleep(50);
  out('N-19', '404 + body.cancel sync throw: events', short(l2) || '(none)', 'state', s2.readyState, 'unhandled', JSON.stringify(unhandled));
  s2.close();
}

// W-05/V-01: fetch が解決済みで、同じティックに close()
{
  let resp;
  globalThis.fetch = () => { resp = sseResponse(['data: x\n\n'], { keepOpen: true }); return Promise.resolve(resp); };
  const s = createEventStream('http://x.invalid/');
  const log = rec(s);
  s.close();
  await sleep(30);
  out('W-05', 'events', short(log), 'body cancelled', resp.wasCancelled(), 'state', s.readyState);
}

// F-44: 中止済みの signal で fetch を呼ばない
{
  let calls = 0;
  globalThis.fetch = async () => { calls++; return sseResponse([]); };
  const s = createEventStream('http://x.invalid/', { signal: AbortSignal.abort() });
  const log = rec(s);
  await sleep(30);
  out('F-44', 'fetch calls', calls, 'events', short(log), 'state', s.readyState);
}

// S-42: 長さ 0 のチャンク、F-28: CR で終わるチャンクの後に次が来ない
{
  globalThis.fetch = async () => sseResponse([new Uint8Array(0), 'data: a\n', new Uint8Array(0), '\n', 'data: b\n\r'], { keepOpen: true });
  const s = createEventStream('http://x.invalid/');
  const log = rec(s);
  await sleep(50);
  out('S-42/F-28', short(log));
  s.close();
}
// F-29: 本文が "data: x\r\r" で終わる
{
  let n = 0;
  globalThis.fetch = async () => (n++ === 0 ? sseResponse(['data: x\r\r']) : sseResponse([], { keepOpen: true }));
  const s = createEventStream('http://x.invalid/', { retryMs: 10 });
  const log = rec(s);
  await sleep(60);
  out('F-29', short(log));
  s.close();
}
globalThis.fetch = realFetch;
await sleep(20);
out('summary', 'uncaught', JSON.stringify(uncaught));
process.exit(0);
