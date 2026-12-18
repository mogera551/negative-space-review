// 三巡目: 空行の来ない data 行を続けたとき(行は毎回終わる。data バッファだけが増える)
// B-004(Y の parser.ts 168 行 #data +=)、B-063/B-085(X の #dataBuffer +=)
import { load, startServer, sse, errInfo } from './common.mjs';
const [name] = process.argv.slice(2);
if (process.argv.includes('--handler')) {
  process.on('unhandledRejection', (e) => console.log(`unhandledRejection: ${e?.constructor?.name} ${String(e?.message).slice(0, 100)}`));
  process.on('uncaughtException', (e) => console.log(`uncaughtException: ${e?.constructor?.name} ${String(e?.message).slice(0, 100)}`));
}
const mod = await load(name);
const line = Buffer.from('data: ' + 'a'.repeat(1024 * 1024 - 7) + '\n');
let sent = 0;
const srv = await startServer((req, res) => {
  sse(res);
  const pump = () => {
    while (sent < 700) {
      sent++;
      if (!res.write(line)) {
        res.once('drain', pump);
        return;
      }
    }
  };
  pump();
});
const s = mod.createEventStream(srv.url, { retryMs: 100000 });
let msgs = 0;
s.on('open', () => console.log('open'));
s.on('message', () => msgs++);
s.on('error', (e) => console.log('error', errInfo(e).slice(0, 200)));
const t0 = Date.now();
const iv = setInterval(() => {
  console.log(`${Math.round((Date.now() - t0) / 1000)}s sent=${sent}MB rs=${s.readyState} msgs=${msgs}`);
  if (Date.now() - t0 > 60000) {
    clearInterval(iv);
    console.log(`final rs=${s.readyState}`);
    process.exit(0);
  }
}, 3000);
