// 5 巡目: (a) パーサーを直接使い、コールバックが例外を投げたときチャンクの残りが失われるか(X-08)
//         (b) 再接続をまたいで、id のないイベントに前の接続の id が付くか(V-03)
import { EventStreamParser, createEventStream, server, sse, rec, show, sleep } from './lib.mjs';
const enc = (s) => new TextEncoder().encode(s);

// (a) onEvent が 1 回目だけ投げる
for (const throwIt of [true, false]) {
  const got = [];
  let n = 0;
  const p = new EventStreamParser({ onEvent: (e) => { got.push(e.data); if (throwIt && n++ === 0) throw new Error('cb'); } });
  let threw = false;
  try { p.push(enc('data: 1\n\ndata: 2\n\ndata: 3\n')); } catch { threw = true; }
  p.push(enc('\ndata: 4\n\n'));
  show(throwIt ? 'X-08 onEvent throws once' : 'X-08 control (no throw)', { threw, got });
}
// (a2) onRetry が投げる
{
  const got = [];
  const p = new EventStreamParser({ onEvent: (e) => got.push(e.data), onRetry: () => { throw new Error('r'); } });
  let threw = false;
  try { p.push(enc('retry: 5\ndata: a\n\ndata: b\n\n')); } catch { threw = true; }
  p.push(enc('data: c\n\n'));
  show('X-08 onRetry throws', { threw, got });
}
// (b) V-03: 接続 1 で id 5、接続 2 では id なし
{
  const s0 = await server((q, r, n) => { sse(r); r.end(n === 1 ? 'id: 5\ndata: a\n\n' : 'data: b\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 30 }); const log = rec(st);
  await sleep(120); st.close(); s0.close();
  show('V-03 id across reconnect', log.filter((x) => x[0] === 'message').slice(0, 3).map((x) => x[1]));
}
process.exit(0);
