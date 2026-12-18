// https の URL で平文の HTTP サーバーにつなぐ(TLS のハンドシェイクが失敗する)。扱いは 'network' の再接続か
import { createEventStream, server, rec, delay, sse } from './lib.mjs';
const srv = await server((req, res) => { sse(res); res.end('data: x\n\n'); });
const s = createEventStream(srv.url.replace('http:', 'https:'), { retryMs: 30 });
const log = rec(s);
await delay(300);
s.close(); srv.close();
const errs = log.filter((e) => e[0] === 'error');
console.log('errors', errs.length, 'first', JSON.stringify(errs[0]?.[1]), 'close count', log.filter((e) => e[0] === 'close').length);
process.exit(0);
