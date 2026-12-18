// E21: https の経路。証明書を作れないので、平文の http サーバーに https:// で送り、
// (1) node:https が使われて TLS の握手が失敗すること、(2) その失敗がどう扱われるか(送り直すか、何回か)を見る。
import { serve } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

let conns = 0;
const s = await serve((req, res) => res.end());
s.server.on('connection', () => conns++);
const q = createUploadQueue({ endpoint: `https://127.0.0.1:${s.port}/up`, retries: 3 });
let r;
const t0 = Date.now();
q.on('failed', (e) => (r = `${e.error.name} code=${e.error.code} msg=${e.error.message.slice(0, 80)}`));
q.on('done', () => (r = 'done'));
q.add({ name: 'x', data: new Uint8Array(3) });
await q.onIdle();
console.log('result:', r, '| TCP 接続数:', conns, '| 経過', Date.now() - t0, 'ms');
await s.close();
