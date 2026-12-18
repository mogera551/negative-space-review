// S-44: URL としては読めるが送れない endpoint(ポート 0、.invalid のホスト)。生成時に拒むか、送信時の誤り(再送)になるか。公開 API、retries 1。
import { createUploadQueue, record, race } from './lib.mjs';
process.on('uncaughtException', (e) => console.log('UNCAUGHT', e.name, e.message));
for (const ep of ['http://127.0.0.1:0/up', 'http://no-such-host.invalid/up']) {
  let q;
  try { q = createUploadQueue({ endpoint: ep, retries: 1 }); } catch (e) { console.log(ep, 'create threw', e.name); continue; }
  const ev = record(q);
  const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(1) });
  const r = await race(q.onIdle(), 5000);
  console.log(ep, 'onIdle', r, 'ms', Date.now() - t0, JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => [e[0], e[2], e[4]])));
}
process.exit(0);
