// 実装から足した行の確かめ: X-04(fetch がない/後で消える)
import { rec, short, sleep, out, createEventStream } from './h.mjs';
const real = globalThis.fetch;
delete globalThis.fetch;
try { createEventStream('http://127.0.0.1:1/'); out('X-04', 'no fetch at create: accepted'); } catch (e) { out('X-04', 'no fetch at create →', e.name, e.message.slice(0, 60)); }
globalThis.fetch = real;
let n = 0;
globalThis.fetch = (...a) => { n++; if (n === 1) { delete globalThis.fetch; } return Promise.reject(new TypeError('first fails')); };
const s = createEventStream('http://127.0.0.1:1/', { retryMs: 30 });
const log = rec(s);
await sleep(200);
out('X-04', 'fetch removed after create:', short(log).slice(0, 120), 'last msg', log.at(-1)?.msg);
s.close();
process.exit(0);
