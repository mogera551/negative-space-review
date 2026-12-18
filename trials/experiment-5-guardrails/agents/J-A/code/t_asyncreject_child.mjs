// 子プロセス: async リスナーの reject / 同期の例外 で終了コードを見る
import { load, startServer, sse } from './common.mjs';
const [name, mode] = process.argv.slice(2);
const mod = await load(name);
const srv = await startServer((req, res) => {
  sse(res);
  res.write('data: a\n\n');
});
const s = mod.createEventStream(srv.url);
s.on('message', mode === 'async' ? async () => { throw new Error('boom-async'); } : () => { throw new Error('boom-sync'); });
setTimeout(() => {
  console.log('still alive after 500ms');
  s.close();
  srv.close();
}, 500);
