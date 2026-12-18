// 3 巡目: S-32(長い id → 431)、P-14(改行のない巨大な行)、F-08(閉じた後の on)、X-07(options に文字列・数値)
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';

// S-32
{
  const big = 'x'.repeat(20000);
  const s0 = await server((q, r, n) => { sse(r); r.end(n === 1 ? `id: ${big}\ndata: a\n\n` : ''); });
  const st = createEventStream(s0.url, { retryMs: 30 }); const log = rec(st);
  await sleep(300); st.close(); s0.close();
  show('S-32 long id', { reqs: s0.reqs.length, log: log.map((x) => x[0] + ':' + (x[1]?.code ? x[1].code + '/' + x[1].status + '/' + x[1].will : typeof x[1] === 'object' ? 'msg' : x[1])) });
}
// P-14 / N-09: 改行なしで 30MB
{
  const s0 = await server(async (q, r) => { sse(r); r.write('data: '); const chunk = 'y'.repeat(1 << 20); for (let i = 0; i < 30; i++) { r.write(chunk); await sleep(5); } });
  const h0 = process.memoryUsage().heapUsed;
  const st = createEventStream(s0.url, { retryMs: 5000 }); rec(st);
  await sleep(1500);
  show('P-14 no newline 30MB', { heapGrowthMB: Math.round((process.memoryUsage().heapUsed - h0) / 1e6), state: st.readyState });
  st.close(); s0.close();
}
// F-08
{
  const st = createEventStream('http://127.0.0.1:9/'); st.close();
  let n = 0; let r = 'ok';
  try { st.on('close', () => n++).on('message', () => n++); } catch (e) { r = e.message; }
  await sleep(50);
  show('F-08 on after closed', { r, calls: n });
}
// X-07: options に文字列・数値・配列
for (const o of ['abc', 5, [], true]) {
  try { const st = createEventStream('http://127.0.0.1:9/', o); show('X-07 options=' + JSON.stringify(o), 'accepted, state=' + st.readyState); st.close(); }
  catch (e) { show('X-07 options=' + JSON.stringify(o), e.constructor.name + ': ' + e.message); }
}
process.exit(0);
