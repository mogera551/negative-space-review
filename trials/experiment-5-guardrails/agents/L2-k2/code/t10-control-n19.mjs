// I-5 の対照: N-19 と同じ偽の応答で、reader.cancel が同期に投げる代わりに reject する Promise を返す
import { rec, short, sleep, out, createEventStream } from './h.mjs';
for (const mode of ['sync-throw', 'reject']) {
  const fake = {
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: { cancel() {}, getReader() { return { read: () => new Promise(() => {}), cancel() { if (mode === 'sync-throw') throw new Error('sync'); return Promise.reject(new Error('async')); } }; } },
  };
  globalThis.fetch = async () => fake;
  const s = createEventStream('http://x.invalid/');
  const log = rec(s);
  await sleep(20);
  let threw = null; try { s.close(); } catch (e) { threw = e.message; }
  await sleep(10);
  out('I-5 control', mode, 'close() threw', threw, 'state', s.readyState, 'events', short(log));
}
process.exit(0);
