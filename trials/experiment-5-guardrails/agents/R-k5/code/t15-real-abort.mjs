// 実際の通信で、message リスナーの中の close() と、OPEN/C-REQ での signal 中止のあと、サーバー側で切断を観測できるか。
import { serve, record, sleep, createEventStream } from './util.mjs';

async function check(name, handler, act) {
  let closedAt = null;
  const srv = await serve((req, res, n) => {
    res.on('close', () => { closedAt = Date.now(); });
    handler(req, res, n);
  });
  const ac = new AbortController();
  const s = createEventStream(`${srv.base}/`, { signal: ac.signal, retryMs: 100000 });
  const log = record(s);
  const t0 = await act(s, ac, srv, log);
  for (let i = 0; i < 100 && closedAt === null; i++) await sleep(10);
  console.log(name.padEnd(36), 'server saw close:', closedAt !== null, closedAt !== null ? `+${closedAt - t0}ms` : '', '| log', log, '| requests', srv.requests.length);
  await srv.stop();
}

const sseHold = (req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: 1\n\ndata: 2\n\n'); };

await check('close() in message listener', sseHold, async (s) => {
  let t0;
  s.on('message', () => { t0 = Date.now(); s.close(); });
  while (t0 === undefined) await sleep(5);
  return t0;
});
await check('signal abort in OPEN', sseHold, async (s, ac, srv, log) => {
  while (!log.includes('open@open')) await sleep(5);
  ac.abort();
  return Date.now();
});
await check('signal abort in C-REQ', () => {}, async (s, ac, srv) => {
  while (srv.requests.length < 1) await sleep(5);
  ac.abort();
  return Date.now();
});
