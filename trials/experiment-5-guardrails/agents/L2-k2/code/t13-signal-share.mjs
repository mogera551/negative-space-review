// V-13 追加: 1 つの signal を 11 本のストリームで共有したときの警告と、close 後の見張りの数
import { getEventListeners } from 'node:events';
import { server, sse, sleep, out, createEventStream } from './h.mjs';
const warnings = [];
process.on('warning', (w) => warnings.push(`${w.name}: ${w.message.slice(0, 90)}`));
const srv = await server((req, res) => sse(res, '', false));
const ac = new AbortController();
const ss = [];
for (let i = 0; i < 11; i++) ss.push(createEventStream(srv.url, { signal: ac.signal }));
await sleep(100);
out('V-13', 'listeners', getEventListeners(ac.signal, 'abort').length, 'warnings', JSON.stringify(warnings));
ss.forEach((s) => s.close());
out('V-13', 'after close()', getEventListeners(ac.signal, 'abort').length);
await srv.close();
process.exit(0);
