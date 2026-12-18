// 同じ配信の 1 つ目のリスナーで close() したとき、2 つ目以降のリスナーは呼ばれるか(SPEC-62 / P-02)。
const calls = [];
globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  calls.push({ resolve, reject });
});
const { createEventStream } = await import('../target/dist/index.js');
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
const ok = (t) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(t)); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } });

for (const type of ['open', 'message', 'error']) {
  calls.length = 0;
  const s = createEventStream('http://x.test/', { retryMs: 1 });
  const log = [];
  s.on(type, () => { log.push(`1st ${type}@${s.readyState}`); s.close(); log.push(`after close: ${s.readyState}`); });
  s.on(type, () => log.push(`2nd ${type}@${s.readyState}`));
  s.on('close', () => log.push('close'));
  if (type === 'error') calls[0].resolve(new Response('', { status: 503 }));
  else calls[0].resolve(ok('data: m\n\n'));
  await settle();
  console.log(type.padEnd(8), JSON.stringify(log));
}
process.exit(0);
