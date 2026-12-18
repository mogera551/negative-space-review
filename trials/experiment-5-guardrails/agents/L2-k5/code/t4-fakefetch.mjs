// N-18 / S-54 / W-07 / F-31 / X-(同期に投げる fetch): globalThis.fetch を差し替えて、前提が破れたときの動きを見る。
// 引数 case を 1 つ取る。uncaught=1 なら uncaughtException を拾わない(プロセスが落ちるかを見る)。
import { createEventStream } from '../target/dist/index.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const which = process.argv[2];
if (process.env.uncaught !== '1') process.on('uncaughtException', (e) => console.log('  uncaughtException:', e.name, e.message));

const sseHeaders = { 'content-type': 'text/event-stream' };
const cases = {
  // N-18: 200 で body が null(モックでよくある new Response(null, {status:200}))
  nullbody: () => async () => new Response(null, { status: 200, headers: sseHeaders }),
  // 対照: 同じモックで body あり、すぐ EOF
  control: () => async () => new Response('data: a\n\n', { status: 200, headers: sseHeaders }),
  // S-54: 本文が文字列のチャンクを返す
  stringchunk: () => async () => new Response(new ReadableStream({ start(c) { c.enqueue('data: a\n\n'); } }), { status: 200, headers: sseHeaders }),
  // W-07: 決して解決しない fetch(ディスパッチャーのタイムアウトが効かない場合の代わり)
  never: () => () => new Promise(() => {}),
  // X: 同期的に投げる fetch(fetch が未定義の環境なども同じ)
  syncthrow: () => () => { throw new TypeError('fetch is not available'); },
};
globalThis.fetch = cases[which]();
const s = createEventStream('http://127.0.0.1:9/', { retryMs: 100 });
const log = [];
console.log(`[${which}] 生成直後 readyState=${s.readyState}`);
s.on('open', () => log.push('open'));
s.on('message', (m) => log.push(`message:${m.data}`));
s.on('error', (e) => log.push(`error:${e.kind}`));
s.on('close', () => log.push('close'));
await sleep(450);
console.log(`  450ms 後 readyState=${s.readyState} events=[${log.join(',')}]`);
s.close();
await sleep(10);
console.log(`  close() 後 readyState=${s.readyState} events=[${log.join(',')}]`);
