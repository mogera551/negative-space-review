// fetch を差し替えた確かめ
// B-012(Y) B-091(X): fetch が同期に投げると最初の 'error' が失われるか
// B-004b(Y) B-022(X): 200 で body null
// B-039(Y): cancel が同期に投げる
import { load, sleep, errInfo } from './common.mjs';
const realFetch = globalThis.fetch;
const events = [];
process.on('uncaughtException', (e) => events.push(`uncaughtException: ${e.constructor.name} ${String(e.message).slice(0, 80)}`));
process.on('unhandledRejection', (e) => events.push(`unhandledRejection: ${e?.constructor?.name} ${String(e?.message).slice(0, 80)}`));

async function syncThrow(name) {
  const mod = await load(name);
  let calls = 0;
  globalThis.fetch = () => {
    calls++;
    throw new TypeError('sync boom');
  };
  const s = mod.createEventStream('http://127.0.0.1:9/', { retryMs: 200 });
  const errs = [];
  s.on('error', (e) => errs.push(`${errInfo(e).slice(0, 60)}@${calls}`));
  await sleep(300);
  s.close();
  globalThis.fetch = realFetch;
  console.log(`${name} sync-throw fetch: fetch calls=${calls} errors seen=${errs.length} ${errs.join(' ; ')}`);
}

async function nullBody(name, kind) {
  const mod = await load(name);
  events.length = 0;
  globalThis.fetch = async () => {
    if (kind === 'null') return new Response(null, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    // 本文が Uint8Array でないチャンクを返す
    return new Response(new ReadableStream({ start(c) { c.enqueue('data: x\n\n'); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  const s = mod.createEventStream('http://127.0.0.1:9/', { retryMs: 100 });
  const log = [];
  s.on('open', () => log.push('open'));
  s.on('error', (e) => log.push('error ' + errInfo(e).slice(0, 60)));
  s.on('close', () => log.push('close'));
  s.on('message', (m) => log.push('message ' + JSON.stringify(m)));
  await sleep(400);
  const rs = s.readyState;
  globalThis.fetch = realFetch;
  console.log(`${name} body=${kind}: rs after 400ms=${rs} events=${log.join(',')} process=${events.join(' ; ')}`);
  s.close();
  await sleep(50);
}

async function cancelThrows() {
  const mod = await load('Y');
  events.length = 0;
  const mkResp = (status) => ({
    status,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: {
      getReader() {
        return { read: () => new Promise(() => {}), cancel() { throw new Error('sync cancel boom'); }, releaseLock() {} };
      },
      cancel() {
        throw new Error('sync body.cancel boom');
      },
    },
  });
  globalThis.fetch = async () => mkResp(200);
  const s = mod.createEventStream('http://127.0.0.1:9/');
  const log = [];
  s.on('open', () => log.push('open'));
  s.on('close', () => log.push('close'));
  await sleep(50);
  for (let i = 0; i < 2; i++) {
    try {
      s.close();
      log.push('close() returned');
    } catch (e) {
      log.push(`close() threw ${e.message}`);
    }
    log.push(`rs=${s.readyState}`);
  }
  console.log('Y cancel-throws (open):', log.join(','));
  globalThis.fetch = async () => mkResp(404);
  const s2 = mod.createEventStream('http://127.0.0.1:9/');
  const log2 = [];
  s2.on('error', (e) => log2.push('error'));
  s2.on('close', () => log2.push('close'));
  await sleep(100);
  console.log('Y body.cancel-throws (404): rs=', s2.readyState, 'events=', log2.join(','), 'process=', events.join(' ; '));
  globalThis.fetch = realFetch;
}

for (const n of ['X', 'Y', 'Z']) await syncThrow(n);
for (const n of ['X', 'Y', 'Z']) await nullBody(n, 'null');
for (const n of ['X', 'Y', 'Z']) await nullBody(n, 'string-chunk');
await cancelThrows();
