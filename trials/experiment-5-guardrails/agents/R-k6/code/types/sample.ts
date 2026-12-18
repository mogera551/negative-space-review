// 依頼の使い方どおりに書いたコードが型検査を通るか
import { createEventStream, type EventStreamError } from '../../target/dist/index.js';

const ac = new AbortController();
const stream = createEventStream('http://localhost/x', { headers: { a: 'b' }, retryMs: 10, signal: ac.signal });
stream.on('open', () => {});
stream.on('message', (ev: { event: string; data: string; id?: string }) => {
  const s: string = ev.event + ev.data + (ev.id ?? '');
  void s;
});
stream.on('error', (err) => {
  const e: EventStreamError = err;
  const c: 'network' | 'disconnected' | 'http_status' | 'content_type' = e.code;
  void c;
});
stream.on('close', () => {});
stream.close();
const st: 'connecting' | 'open' | 'closed' = stream.readyState;
void st;

// 型の誤りは弾かれるべき
// @ts-expect-error unknown event name
stream.on('foo', () => {});
// @ts-expect-error wrong listener arg
stream.on('message', (ev: number) => {});
