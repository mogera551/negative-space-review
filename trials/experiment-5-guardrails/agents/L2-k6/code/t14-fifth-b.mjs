// 5 巡目 b: (K) open リスナーで close() したらサーバー側も切れるか
//           (J) 開いた後の再接続で致命的な応答が来たときの順序
//           (R) AbortSignal.timeout / AbortSignal.any の派生 signal で閉じるか
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';

{ // K
  let serverClosed = false;
  const s0 = await server((q, r) => { sse(r); r.write('data: 1\n\n'); r.on('close', () => (serverClosed = true)); });
  const st = createEventStream(s0.url); const log = rec(st);
  st.on('open', () => st.close());
  await sleep(150); s0.close();
  show('K open-listener close', { serverClosed, log: log.map((x) => x[0]) });
}
{ // J
  const s0 = await server((q, r, n) => { if (n === 1) { sse(r); r.end('data: a\n\n'); } else { r.writeHead(404); r.end(); } });
  const st = createEventStream(s0.url, { retryMs: 30 }); const log = rec(st);
  await sleep(200); s0.close();
  show('J open then fatal', log.map((x) => x[0] + ':' + (x[1]?.code ? x[1].code + '/' + x[1].state : typeof x[1] === 'string' ? x[1] : 'msg')));
}
{ // R
  const s0 = await server((q, r) => { sse(r); r.write('data: 1\n\n'); });
  const t = Date.now();
  const st = createEventStream(s0.url, { signal: AbortSignal.timeout(120) });
  let closedAt = 0; st.on('close', () => (closedAt = Date.now() - t));
  const ac = new AbortController();
  const st2 = createEventStream(s0.url, { signal: AbortSignal.any([ac.signal]) });
  let closed2 = false; st2.on('close', () => (closed2 = true));
  await sleep(60); ac.abort();
  await sleep(150); s0.close();
  show('R derived signals', { timeoutClosedAtMs: closedAt, state: st.readyState, anyClosed: closed2, state2: st2.readyState });
}
process.exit(0);
