// 子プロセス: 改行のない本文を約 600MB 送り続けたとき、部品がどうなるか(B-004a Y / B-063 B-085 X)
import { load, startServer, sse, errInfo } from './common.mjs';
const [name, mode] = process.argv.slice(2);
const handlers = process.argv.includes('--handler');
if (handlers) {
  process.on('unhandledRejection', (e) => console.log(`unhandledRejection: ${e?.constructor?.name} ${String(e?.message).slice(0, 100)}`));
  process.on('uncaughtException', (e) => console.log(`uncaughtException: ${e?.constructor?.name} ${String(e?.message).slice(0, 100)}`));
}
const mod = await load(name);
const MB = Buffer.alloc(1024 * 1024, mode === 'data' ? 0x61 : 0x61);
let sent = 0;
const srv = await startServer((req, res) => {
  sse(res);
  if (mode === 'data') res.write('data: ');
  const pump = () => {
    while (sent < 700) {
      sent++;
      if (!res.write(MB)) {
        res.once('drain', pump);
        return;
      }
    }
  };
  pump();
});
const s = mod.createEventStream(srv.url, { retryMs: 100000 });
s.on('open', () => console.log('open'));
s.on('error', (e) => console.log('error', errInfo(e).slice(0, 200)));
const t0 = Date.now();
const iv = setInterval(() => {
  console.log(`${Math.round((Date.now() - t0) / 1000)}s sent=${sent}MB rs=${s.readyState} rss=${Math.round(process.memoryUsage().rss / 1e6)}MB`);
  if (sent >= 700 && Date.now() - t0 > 5000) {
    clearInterval(iv);
    setTimeout(() => {
      console.log(`final rs=${s.readyState}`);
      process.exit(0);
    }, 3000);
  }
}, 2000);
