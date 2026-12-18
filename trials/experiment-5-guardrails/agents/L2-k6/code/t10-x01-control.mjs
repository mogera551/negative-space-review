// X-01 / I-7 の対照: 同じ 3 ブロックを、1 チャンク(元の実験)と、別々のチャンク(条件を 1 つだけ変える)で送る
import { createEventStream, server, sse, show, sleep } from './lib.mjs';
for (const split of [false, true]) {
  const s0 = await server(async (q, r) => {
    sse(r);
    const blocks = ['id: 1\ndata: 1\n\n', 'id: 2\ndata: 2\n\n', 'id: 3\nretry: 77\n\n'];
    if (!split) r.write(blocks.join(''));
    else for (const b of blocks) { r.write(b); await sleep(40); }
  });
  const st = createEventStream(s0.url);
  const seen = [];
  st.on('message', (ev) => { seen.push(ev.id); st.close(); });
  await sleep(250); s0.close();
  show(split ? 'X-01 control (separate chunks)' : 'X-01 (one chunk)', { delivered: seen, lastEventIdAfterClose: st.lastEventId });
}
process.exit(0);
