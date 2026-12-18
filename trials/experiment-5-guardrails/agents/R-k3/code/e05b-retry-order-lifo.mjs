// E5b: 再送待ちが複数あるとき、戻る順番(決まった手順で再現する版)。
// concurrency 2。a, b の 2 本が届いたらサーバー側で queue.pause() し、両方に 503 を返す。
// 再送待ち(30ms)が両方過ぎてから resume し、次に送られる順を見る。
import { serve, readBody, sleep } from './lib.mjs';
const { createUploadQueueWith } = await import('../target/dist/queue.js');

const seen = [];
let q;
let firstRound = [];
let release;
const both = new Promise((r) => (release = r));
const s = await serve(async (req, res) => {
  await readBody(req);
  const name = req.url.split('/').pop();
  seen.push(name);
  if (firstRound.length < 2 && (name === 'a' || name === 'b')) {
    firstRound.push(name);
    if (firstRound.length === 2) {
      q.pause();
      release();
    }
    await both;
    // a を先に失敗させ、少しおいて b を失敗させる
    await sleep(name === 'a' ? 0 : 10);
    res.statusCode = 503;
    res.end();
    return;
  }
  res.end();
});
q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 2 }, { retryDelay: () => 30 });
for (const n of ['a', 'b', 'c', 'd']) q.add({ name: n, data: new Uint8Array(1) });
await both;
await sleep(150);
console.log('pause 中までに届いた順:', seen.join(','));
q.resume();
await q.onIdle();
console.log('全体の届いた順:', seen.join(','));
await s.close();
