// 6 巡目: グローバルの fetch を差し替えて、実際のサーバーでは作りにくい応答を直接与える
//  F-18 本文が null の 200 event-stream / X-11 close() 後に解決した応答の本文を取り消すか(fetch が signal を無視する場合)
//  X-12 非 http(s) へのリダイレクト / P-05・P-06 重複 / N-03・C-18 close が出ないこと / C-15 長いリスナー
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';
const realFetch = globalThis.fetch;

{ // F-18
  globalThis.fetch = async () => new Response(null, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const st = createEventStream('http://127.0.0.1:9/', { retryMs: 5000 }); const log = rec(st);
  await sleep(50); globalThis.fetch = realFetch;
  show('F-18 null body', log.map((x) => x[0] + ':' + JSON.stringify(x[1])));
}
{ // X-11: signal を無視して 100ms 後に解決する fetch。close() は 30ms で呼ぶ
  let cancelled = 'no';
  globalThis.fetch = () => new Promise((res) => setTimeout(() => res(new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('data: late\n\n')); },
    cancel() { cancelled = 'yes'; },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } })), 100));
  const st = createEventStream('http://127.0.0.1:9/', { retryMs: 5000 }); const log = rec(st);
  await sleep(30); st.close(); await sleep(150); globalThis.fetch = realFetch;
  show('X-11 late response after close', { log: log.map((x) => x[0]), bodyCancelled: cancelled });
}
{ // X-11 対照: 同じ fetch で close() しない
  let cancelled = 'no';
  globalThis.fetch = () => new Promise((res) => setTimeout(() => res(new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('data: late\n\n')); },
    cancel() { cancelled = 'yes'; },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } })), 100));
  const st = createEventStream('http://127.0.0.1:9/', { retryMs: 5000 }); const log = rec(st);
  await sleep(180); globalThis.fetch = realFetch;
  show('X-11 control (no close)', { log: log.map((x) => x[0]), bodyCancelled: cancelled });
  st.close();
  await sleep(20);
  show('X-11 control after close', { bodyCancelled: cancelled });
}
{ // X-12: Location が ftp: / data:
  for (const loc of ['ftp://127.0.0.1/x', 'data:text/event-stream,data:%20x%0A%0A']) {
    const s0 = await server((q, r) => { r.writeHead(302, { location: loc }); r.end(); });
    const st = createEventStream(s0.url, { retryMs: 50 }); const log = rec(st);
    await sleep(250); st.close(); s0.close();
    const errs = log.filter((x) => x[0] === 'error');
    show('X-12 redirect to ' + loc.slice(0, 5), { reqs: s0.reqs.length, nErr: errs.length, first: errs[0] && errs[0][1].code + '/' + errs[0][1].will + '/' + errs[0][1].cause, opens: log.filter((x) => x[0] === 'open').length });
  }
}
{ // P-05 / P-06: Last-Event-ID を無視して毎回最初から送るサーバー
  const s0 = await server((q, r) => { sse(r); r.end('id: 1\ndata: a\n\nid: 2\ndata: b\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 30 }); const log = rec(st);
  await sleep(100); st.close(); s0.close();
  show('P-05/P-06 server ignores LEI', { msgs: log.filter((x) => x[0] === 'message').map((x) => x[1].id).slice(0, 6), leiSent: s0.reqs.slice(0, 3).map((r) => r.headers['last-event-id'] ?? null) });
}
{ // N-03 / C-18: 拒否先へ 1 秒。close は出ないまま
  const tmp = await server(() => {}); const port = tmp.port; tmp.close(); await sleep(20);
  const st = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 20 });
  let closes = 0, errs = 0; st.on('close', () => closes++); st.on('error', () => errs++);
  await sleep(1000);
  show('N-03/C-18 before close()', { closes, errs, state: st.readyState });
  st.close();
  show('N-03/C-18 after close()', { closes });
}
{ // C-15: message リスナーが 300ms 同期で止める間、次のメッセージの受信が遅れるか
  const s0 = await server(async (q, r) => { sse(r); r.write('data: 1\n\n'); await sleep(50); r.write('data: 2\n\n'); });
  const t = Date.now();
  const st = createEventStream(s0.url);
  const at = [];
  st.on('message', (ev) => { at.push(ev.data + '@' + (Date.now() - t)); if (ev.data === '1') { const e = Date.now() + 300; while (Date.now() < e); } });
  await sleep(600); st.close(); s0.close();
  show('C-15 blocking listener', at);
}
process.exit(0);
