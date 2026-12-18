// 再接続する error で、1 つ目のリスナーが close() → 2 つ目のリスナーに willReconnect:true のまま届くか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => { sse(res); res.end(); });
const s = createEventStream(server.url, { retryMs: 10 });
const log = [];
s.on('error', () => { log.push('L1 error -> close()'); s.close(); });
s.on('error', (e) => log.push(`L2 error willReconnect=${e.willReconnect} readyState=${s.readyState}`));
s.on('close', () => log.push('close'));
await sleep(150);
console.log(JSON.stringify(log), 'requests:', server.reqs.length);
await server.close();
