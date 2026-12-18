// 'message' のリスナーの中で signal を中止したとき(close() と同じか)、AbortSignal.timeout で止まるか
import { createEventStream, server, delay, sse } from './lib.mjs';

const srv = await server((req, res) => { sse(res); res.write('data: 1\n\ndata: 2\n\nretry: 1\n'); setTimeout(() => res.end(), 20); });
const ac = new AbortController();
const s = createEventStream(srv.url, { signal: ac.signal, retryMs: 10 });
const log = [];
s.on('message', (ev) => { log.push('m' + ev.data); ac.abort(); });
s.on('error', (e) => log.push('error:' + e.kind));
s.on('close', () => log.push('close:' + s.readyState));
await delay(150);
console.log('abort in listener:', log, 'requests', srv.requests.length);

const s2 = createEventStream(srv.url, { signal: AbortSignal.timeout(80), retryMs: 10 });
const log2 = [];
s2.on('open', () => log2.push('open'));
s2.on('error', (e) => log2.push('error:' + e.kind));
s2.on('close', () => log2.push('close'));
await delay(200);
console.log('AbortSignal.timeout:', log2, s2.readyState);
srv.close();
process.exit(0);
