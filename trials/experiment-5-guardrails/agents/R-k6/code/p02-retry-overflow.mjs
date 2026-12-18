// 大きな retry / retryMs で setTimeout があふれるか
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

const mode = process.argv[2] ?? 'server';
process.on('warning', (w) => console.log('warning:', w.name, w.message.split('\n')[0]));

const server = await startServer((_q, res) => {
  sse(res);
  res.end(mode === 'server' ? 'retry: 3000000000\n\ndata: x\n\n' : 'data: x\n\n');
});
const opts = mode === 'server' ? { retryMs: 60_000 } : { retryMs: 2 ** 31 };
const s = createEventStream(server.url, opts);
let errors = 0;
s.on('error', () => errors++);
await sleep(500);
console.log(`mode=${mode} opts=${JSON.stringify(opts)} requests in 500ms: ${server.reqs.length}, errors: ${errors}`);
s.close();
await server.close();
