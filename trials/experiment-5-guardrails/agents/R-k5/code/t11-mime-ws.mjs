// D-4 の修正(HTTP の空白だけを取り除く)の確認。Response のヘッダーに直接値を入れる。
const queue = [];
globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  queue.push(resolve);
});
const { createEventStream } = await import('../target/dist/index.js');
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

for (const ct of ['\u00a0text/event-stream', 'text/event-stream\u00a0', '\ftext/event-stream', 'text/event-stream;charset=utf-8', 'text/event-stream ;', ' text/event-stream', 'text/event-stream/x', 'text/eventstream']) {
  queue.length = 0;
  const s = createEventStream('http://x.test/', { retryMs: 100000 });
  const log = [];
  s.on('open', () => log.push('open'));
  s.on('error', (e) => log.push('error:' + e.kind));
  const h = new Headers();
  try { h.set('content-type', ct); } catch (e) { console.log(JSON.stringify(ct), 'Headers rejects', e.message); s.close(); continue; }
  queue[0](new Response(new ReadableStream({}), { status: 200, headers: h }));
  await settle();
  s.close();
  console.log(JSON.stringify(ct).padEnd(40), 'stored', JSON.stringify(h.get('content-type')).padEnd(40), log);
}
process.exit(0);
