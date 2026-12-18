// 4 巡目: F-26(TLS の失敗: https で平文の http サーバーへ)、W-17(1 つの接続で error が 2 回出ないか)
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';
{
  const s0 = await server((q, r) => { sse(r); r.end(); });
  const st = createEventStream(`https://127.0.0.1:${s0.port}/`, { retryMs: 50 }); const log = rec(st);
  await sleep(300); st.close(); s0.close();
  const errs = log.filter((x) => x[0] === 'error');
  show('F-26 TLS failure', { nErr: errs.length, first: errs[0]?.[1], open: log.some((x) => x[0] === 'open') });
}
{
  // 本文を書いた直後に、終わり(end)と破棄(destroy)を重ねる
  const s0 = await server((q, r) => { sse(r); r.write('data: a\n\n'); setTimeout(() => { r.end(); q.socket.destroy(); }, 20); });
  const st = createEventStream(s0.url, { retryMs: 100000 }); const log = rec(st);
  await sleep(300); st.close(); s0.close();
  show('W-17 end+destroy', { seq: log.map((x) => x[0] + (x[1]?.code ? ':' + x[1].code : '')), reqs: s0.reqs.length });
}
process.exit(0);
