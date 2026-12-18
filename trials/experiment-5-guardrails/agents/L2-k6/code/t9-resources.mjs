// 2 巡目: 再接続を多数繰り返したとき資源が積もらないか、close() の後に何も残らないか(W-09、F-38、§6)
import { getEventListeners } from 'node:events';
import { createEventStream, server, sse, show, sleep } from './lib.mjs';

const tmp = await server(() => {}); const port = tmp.port; tmp.close(); await sleep(20);
const ac = new AbortController();
const before = process.getActiveResourcesInfo().length;
const st = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 0, signal: ac.signal });
let n = 0; st.on('error', () => n++);
await sleep(1500);
show('W-09 many retries', { errors: n, abortListeners: getEventListeners(ac.signal, 'abort').length, heapMB: Math.round(process.memoryUsage().heapUsed / 1e6), resources: process.getActiveResourcesInfo().length - before });
ac.abort();
await sleep(100);
const after = n;
await sleep(300);
show('after abort', { newErrors: n - after, abortListeners: getEventListeners(ac.signal, 'abort').length, resources: process.getActiveResourcesInfo().filter((r) => r !== 'TTYWrap') });

// 開いた接続を close() した後、サーバー側でも切れるか
let serverClosed = false;
const s0 = await server((q, r) => { sse(r); r.write('data: 1\n\n'); r.on('close', () => { serverClosed = true; }); });
const s2 = createEventStream(s0.url);
await sleep(100); s2.close(); await sleep(100);
show('close releases connection', { serverClosed });
s0.close();
process.exit(0);
