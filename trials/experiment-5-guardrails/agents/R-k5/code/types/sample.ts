// 依頼文(brief.md)の使い方が、公開した型で通るか。
import { createEventStream } from '../../target/dist/index.js';
const ac = new AbortController();
const stream = createEventStream('http://x/', { headers: { a: 'b' }, retryMs: 1000, signal: ac.signal });
stream.on('open', () => {});
stream.on('message', (ev: { event: string; data: string; id?: string }) => { void ev; });
stream.on('error', (err) => { const k: string = err.kind; void k; });
stream.on('close', () => {});
stream.close();
const rs: 'connecting' | 'open' | 'closed' = stream.readyState;
void rs;
// @ts-expect-error 4 つ以外の type は型で弾かれる
stream.on('foo', () => {});
