// エラーメッセージと url プロパティに URL の資格情報やクエリのトークンがそのまま入るか
import { startServer, createEventStream, sleep } from './lib.mjs';

const server = await startServer((_q, res) => res.writeHead(503).end());
const s = createEventStream(`${server.url}?access_token=SECRET123`, { retryMs: 1000 });
s.on('error', (e) => console.log('error.message:', e.message));
await sleep(100);
s.close();

const s2 = createEventStream(`http://alice:p%40ss@127.0.0.1:${server.port}/events`, { retryMs: 1000 });
console.log('url property:', s2.url);
s2.on('error', (e) => console.log('error.message:', e.message));
await sleep(100);
s2.close();
await server.close();
