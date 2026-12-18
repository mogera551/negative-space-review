// 状態遷移と終了の境界。globalThis.fetch を差し替えて手で応答する。
const calls = [];
globalThis.fetch = (url, init) =>
  new Promise((resolve, reject) => {
    const c = { url: String(url), init, resolve, reject };
    init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    calls.push(c);
  });
const { createEventStream } = await import('../target/dist/index.js');
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
const okResponse = (text, ct = 'text/event-stream') =>
  new Response(new ReadableStream({ start(c) { if (text !== null) { c.enqueue(new TextEncoder().encode(text)); } } }), { status: 200, headers: { 'content-type': ct } });

function rec(s) {
  const log = [];
  for (const t of ['open', 'message', 'error', 'close']) s.on(t, (x) => log.push(`${t}${t === 'error' ? ':' + x.kind : ''}${t === 'message' ? ':' + x.data : ''}@${s.readyState}`));
  return log;
}
async function scenario(name, fn) {
  calls.length = 0;
  try {
    const out = await fn();
    console.log(name.padEnd(48), JSON.stringify(out));
  } catch (e) {
    console.log(name.padEnd(48), 'THREW', e);
  }
}

await scenario('404 -> close() in error listener', async () => {
  const s = createEventStream('http://x.test/');
  const log = rec(s);
  s.on('error', () => s.close());
  calls[0].resolve(new Response('nf', { status: 404 }));
  await settle();
  return log;
});

await scenario('signal abort in error listener (reestablish)', async () => {
  const ac = new AbortController();
  const s = createEventStream('http://x.test/', { signal: ac.signal, retryMs: 1 });
  const log = rec(s);
  s.on('error', () => ac.abort());
  calls[0].resolve(new Response('busy', { status: 503 }));
  await settle();
  await new Promise((r) => setTimeout(r, 20));
  return { log, calls: calls.length };
});

await scenario('close() twice + abort after close', async () => {
  const ac = new AbortController();
  const s = createEventStream('http://x.test/', { signal: ac.signal });
  const log = rec(s);
  s.close(); s.close(); ac.abort();
  await settle();
  return log;
});

await scenario('pre-aborted signal: fetch calls & events', async () => {
  const ac = new AbortController(); ac.abort();
  const s = createEventStream('http://x.test/', { signal: ac.signal });
  const st = s.readyState;
  const log = rec(s);
  await settle();
  return { st, log, calls: calls.length };
});

await scenario('close() in message listener mid-chunk', async () => {
  const s = createEventStream('http://x.test/');
  const log = rec(s);
  s.on('message', (m) => { if (m.data === '1') s.close(); });
  calls[0].resolve(okResponse('data: 1\n\ndata: 2\n\nretry: 5\n'));
  await settle();
  return log;
});

await scenario('listener throws in open; stream continues', async () => {
  const errs = [];
  const h = (e) => errs.push(String(e));
  process.on('uncaughtException', h);
  const s = createEventStream('http://x.test/');
  s.on('open', () => { throw new Error('boom'); });
  const log = rec(s);
  calls[0].resolve(okResponse('data: a\n\n'));
  await settle();
  s.close();
  await settle();
  process.off('uncaughtException', h);
  return { log, errs };
});

await scenario('on() during dispatch not called this time', async () => {
  const s = createEventStream('http://x.test/');
  const log = [];
  const late = () => log.push('late');
  s.on('open', () => { log.push('first'); s.on('open', late); });
  calls[0].resolve(okResponse(null));
  await settle();
  s.close();
  return log;
});

await scenario('close() inside close listener', async () => {
  const s = createEventStream('http://x.test/');
  const log = rec(s);
  s.on('close', () => s.close());
  s.close();
  await settle();
  return log;
});

await scenario('request init used', async () => {
  const s = createEventStream(new URL('http://x.test/a?b#frag'), { headers: [['X-A', '1'], ['Accept', 'text/html'], ['Last-Event-ID', ' 9 ']] });
  const i = calls[0].init;
  s.close();
  await settle();
  return { url: calls[0].url, method: i.method, cache: i.cache, redirect: i.redirect, headers: [...new Headers(i.headers)] };
});

await scenario('error object shape (503)', async () => {
  const s = createEventStream('http://x.test/', { retryMs: 100000 });
  let err;
  s.on('error', (e) => { err = e; });
  calls[0].resolve(new Response('', { status: 503 }));
  await settle();
  s.close();
  return { isError: err instanceof Error, name: err.name, kind: err.kind, status: err.status, hasCause: 'cause' in err, keys: Object.keys(err) };
});

await scenario('error object shape (network)', async () => {
  const s = createEventStream('http://x.test/', { retryMs: 100000 });
  let err;
  s.on('error', (e) => { err = e; });
  calls[0].reject(new TypeError('fetch failed'));
  await settle();
  s.close();
  return { kind: err.kind, status: err.status, hasStatus: 'status' in err, cause: String(err.cause) };
});

await scenario('ordering: close vs error listener microtask', async () => {
  const s = createEventStream('http://x.test/');
  const log = [];
  s.on('error', () => { log.push('error'); queueMicrotask(() => log.push('micro-from-error')); });
  s.on('close', () => log.push('close'));
  calls[0].resolve(new Response('', { status: 400 }));
  await settle();
  return log;
});

process.exit(0);
