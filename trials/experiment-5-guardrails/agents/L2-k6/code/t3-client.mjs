// 偽の node:http サーバーを相手にクライアントを動かす
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';
const only = process.argv[2];
const uncaught = [];
process.on('uncaughtException', (e) => uncaught.push(e.message));
const C = {};

C.basic = async () => { // V-16 W-16 P-07 W-07 F-41 F-51 F-37
  const s0 = await server((req, res) => { sse(res); res.end('data: a\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 100, headers: { 'Last-Event-ID': 'init' } });
  const log = rec(st);
  const t = Date.now();
  await sleep(60); const midState = st.readyState;
  await sleep(250); st.close(); s0.close();
  show('basic', { log: log.map((x) => x[0] + ':' + (x[1]?.code ?? x[1]?.data ?? x[1])), midState, reqs: s0.reqs.map((r) => [r.t - t, r.headers['last-event-id'], r.headers.accept, r.headers['cache-control']]) });
};
C.timing = async () => { // W-10 W-11 C-04
  const s0 = await server((req, res) => { sse(res); res.end(); });
  const st = createEventStream(s0.url, { retryMs: 100 });
  let tErr = 0;
  st.on('error', () => { tErr = Date.now(); const e = Date.now() + 200; while (Date.now() < e); throw new Error('err-listener'); });
  await sleep(500); st.close(); s0.close();
  show('W-11/C-04', { gaps: s0.reqs.slice(1).map((r, i) => r.t - s0.reqs[i].t), uncaught: uncaught.splice(0) });
};
C.retry = async () => { // V-12 P-11 F-50 P-10
  const s0 = await server((req, res, n) => {
    if (n === 1) { sse(res); res.end('retry: 50\nretry: 150\n\n'); }
    else if (n === 2) { res.writeHead(503, { 'retry-after': '0' }); res.end(); }
    else { sse(res); res.end(); }
  });
  const st = createEventStream(s0.url, { retryMs: 5000 });
  await sleep(600); st.close(); s0.close();
  show('V-12/P-11/F-50/P-10', { gaps: s0.reqs.slice(1).map((r, i) => r.t - s0.reqs[i].t) });
};
async function status(label, handler, wait = 300) {
  const s0 = await server(handler);
  const st = createEventStream(s0.url, { retryMs: 100 });
  const log = rec(st);
  await sleep(wait); st.close(); s0.close();
  show(label, { log: log.slice(0, 4).map((x) => x[0] + ':' + JSON.stringify(x[1])), reqs: s0.reqs.length });
}
C.status = async () => {
  await status('P-08 502 html', (q, r) => { r.writeHead(502, { 'content-type': 'text/html' }); r.end('<html>bad gateway</html>'); }, 250);
  await status('P-09 200 html', (q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<html/>'); });
  await status('S-43 upper', (q, r) => { r.writeHead(200, { 'content-type': 'TEXT/Event-Stream; charset=utf-8' }); r.write('data: x\n\n'); });
  await status('S-44 spaces', (q, r) => { r.writeHead(200, { 'content-type': ' text/event-stream ;x' }); r.write('data: x\n\n'); });
  await status('S-45 dup', (q, r) => { r.setHeader('content-type', ['text/event-stream', 'text/html']); r.writeHead(200); r.write('data: x\n\n'); });
  await status('S-46 x', (q, r) => { r.writeHead(200, { 'content-type': 'text/event-streamx' }); r.end(); });
  await status('S-46 +json', (q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream+json' }); r.end(); });
  await status('S-50 599', (q, r) => { r.writeHead(599); r.end(); });
  await status('S-50 600', (q, r) => { r.writeHead(600); r.end(); });
  await status('S-50 999', (q, r) => { r.writeHead(999); r.end(); });
  await status('S-52 no ctype', (q, r) => { r.removeHeader('content-type'); r.writeHead(200); r.end('data: x\n\n'); });
  await status('S-53 204', (q, r) => { r.writeHead(204); r.end(); });
  await status('F-19 201', (q, r) => { r.writeHead(201, { 'content-type': 'text/event-stream' }); r.write('data: x\n\n'); });
  await status('F-19 206', (q, r) => { r.writeHead(206, { 'content-type': 'text/event-stream' }); r.write('data: x\n\n'); });
  await status('F-40 302 no Location', (q, r) => { r.writeHead(302); r.end(); });
  await status('F-20 redirect loop', (q, r) => { r.writeHead(302, { location: '/' }); r.end(); }, 400);
  await status('F-23 charset sjis', (q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream; charset=shift_jis' }); r.write(Buffer.from([0x64, 0x61, 0x74, 0x61, 0x3a, 0x20, 0x82, 0xa0, 0x0a, 0x0a])); });
  await status('N-15 json', (q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{}'); });
};
C.redirect = async () => { // F-21 V-22 F-22
  const b = await server((req, res) => { sse(res); res.end('data: b\n\n'); });
  const a = await server((req, res) => { res.writeHead(307, { location: `http://localhost:${b.port}/final` }); res.end(); });
  const st = createEventStream(a.url, { retryMs: 100, headers: { authorization: 'Bearer T', 'x-token': 'X' } });
  rec(st);
  await sleep(250); st.close(); a.close(); b.close();
  show('F-21/V-22/F-22', { aReqs: a.reqs.length, bReqs: b.reqs.length, url: st.url, bAuth: b.reqs[0]?.headers.authorization, bX: b.reqs[0]?.headers['x-token'] });
};
C.headers = async () => { // V-20 S-37 S-56 S-36 V-06 N-14 V-09 V-04 V-05
  const s0 = await server((req, res, n) => { sse(res); res.end(n === 1 ? 'id: 9\n\n' : n === 2 ? 'id:\ndata: x\n\n' : ''); });
  const st = createEventStream(s0.url, { retryMs: 50, headers: { accept: 'text/plain', 'CACHE-CONTROL': 'max-age=1', 'x-u': undefined, 'Last-Event-ID': 'user' } });
  await sleep(200); st.close(); s0.close();
  show('headers', s0.reqs.slice(0, 3).map((r) => [r.headers.accept, r.headers['cache-control'], r.headers['x-u'], r.headers['last-event-id']]));
};
C.badid = async () => { // V-04 V-05 (control: ascii id)
  for (const id of ['日本語', '\u00e9', '  sp  ', 'ascii']) {
    const s0 = await server((req, res, n) => { sse(res); res.end(n === 1 ? `id: ${id}\ndata: x\n\n` : ''); });
    const st = createEventStream(s0.url, { retryMs: 50 });
    const log = rec(st);
    await sleep(400); st.close(); s0.close();
    show('V-04/05 id=' + JSON.stringify(id), { reqs: s0.reqs.length, lei: s0.reqs.slice(1, 2).map((r) => r.headers['last-event-id']), errs: log.filter((x) => x[0] === 'error').map((x) => x[1].code + '/' + x[1].cause).slice(0, 4), nErr: log.filter((x) => x[0] === 'error').length, lastEventId: st.lastEventId });
  }
};
C.badreq = async () => { // S-39 N-23
  for (const h of [{ host: 'evil.example' }, { connection: 'close' }, { 'content-length': '5' }, { 'content-type': 'application/json' }, { 'transfer-encoding': 'chunked' }, { expect: '100-continue' }, { upgrade: 'websocket' }, { 'keep-alive': 'timeout=5' }]) {
    const s0 = await server((req, res) => { sse(res); res.end('data: x\n\n'); });
    const st = createEventStream(s0.url, { retryMs: 50, headers: h });
    const log = rec(st);
    await sleep(250); st.close(); s0.close();
    show('S-39/N-23 ' + JSON.stringify(h), { reqs: s0.reqs.length, sent: s0.reqs[0] ? s0.reqs[0].headers[Object.keys(h)[0]] : undefined, errs: log.filter((x) => x[0] === 'error').map((x) => x[1].code + '/' + x[1].cause).slice(0, 2), nErr: log.filter((x) => x[0] === 'error').length });
  }
};
C.closing = async () => { // W-03 F-13 N-07 P-17 W-06 W-08
  const hang = await server(() => {});
  let st = createEventStream(hang.url); let log = rec(st);
  await sleep(100); st.close(); await sleep(100);
  show('W-03 close during fetch', { log, reqs: hang.reqs.length }); hang.close();
  const open = await server((q, r) => { sse(r); r.write('data: 1\n\n'); });
  st = createEventStream(open.url); log = rec(st);
  await sleep(100); st.close(); await sleep(100);
  show('W-06 close while reading', log.map((x) => x[0])); open.close();
  const dis = await server((q, r) => { sse(r); r.end(); });
  st = createEventStream(dis.url, { retryMs: 150 }); log = rec(st);
  await sleep(60); st.close(); await sleep(250);
  show('W-08 close during wait', { log: log.map((x) => x[0]), reqs: dis.reqs.length });
  const ac = new AbortController();
  st = createEventStream(dis.url, { retryMs: 150, signal: ac.signal }); log = rec(st);
  await sleep(60); ac.abort(); await sleep(250);
  show('W-08 abort during wait', { log: log.map((x) => x[0]), reqs: dis.reqs.length }); dis.close();
};
C.reentry = async () => {
  const s0 = await server((q, r) => { sse(r); r.write('id: 1\ndata: 1\n\nid: 2\ndata: 2\n\nid: 3\nretry: 77\n\n'); });
  // C-06 N-04 N-25 X-01 V-10
  let st = createEventStream(s0.url); let seq = [];
  st.on('message', (ev) => { seq.push('L1:' + ev.data + ':lastId=' + st.lastEventId); st.close(); });
  st.on('message', (ev) => seq.push('L2:' + ev.data + ':state=' + st.readyState));
  st.on('close', () => seq.push('close'));
  await sleep(150);
  show('C-06/N-04/N-25/X-01', { seq, lastEventIdAfterClose: st.lastEventId });
  // control: close() in last listener only
  st = createEventStream(s0.url); seq = [];
  st.on('message', (ev) => seq.push('L1:' + ev.data));
  st.on('message', (ev) => { seq.push('L2:' + ev.data); st.close(); });
  st.on('close', () => seq.push('close'));
  await sleep(150);
  show('N-04 control (close in last listener)', seq);
  // C-09 abort from listener
  const ac = new AbortController();
  st = createEventStream(s0.url, { signal: ac.signal }); seq = [];
  st.on('message', (ev) => { seq.push('m' + ev.data); ac.abort(); });
  st.on('close', () => seq.push('close'));
  await sleep(150); show('C-09', seq);
  // N-06 C-07: open
  st = createEventStream(s0.url); seq = [];
  st.on('open', () => { seq.push('O1'); st.close(); });
  st.on('open', () => seq.push('O2 state=' + st.readyState));
  st.on('message', () => seq.push('msg'));
  st.on('close', () => seq.push('close'));
  await sleep(150); show('N-06/C-07', seq);
  // C-02 open listener throws
  st = createEventStream(s0.url); seq = [];
  st.on('open', () => { throw new Error('open-throw'); });
  st.on('message', (ev) => seq.push('m' + ev.data));
  await sleep(150); st.close(); show('C-02', { seq, uncaught: uncaught.splice(0) });
  // C-10 off during dispatch, C-11 on during dispatch, C-23 self-off, C-17 this, F-14 same obj, C-19 order
  st = createEventStream(s0.url); seq = [];
  const L3 = (ev) => seq.push('L3:' + ev.data);
  const self = function (ev) { seq.push('self:' + ev.data + ':this=' + (this === undefined ? 'undefined' : this === st ? 'stream' : typeof this)); st.off('message', self); };
  st.on('message', (ev) => { seq.push('L1:' + ev.data); ev.data = 'mut'; if (seq.length === 1) { st.off('message', L3); st.on('message', (e) => seq.push('new:' + e.data)); } });
  st.on('message', self);
  st.on('message', L3);
  await sleep(150); st.close(); show('C-10/C-11/C-23/C-17/F-14', seq);
  s0.close();
  // W-14 rethrow order
  const s1 = await server((q, r) => { sse(r); r.write('data: 1\n\ndata: 2\n\n'); });
  st = createEventStream(s1.url); seq = [];
  process.prependListener('uncaughtException', function h() { seq.push('rethrow'); process.off('uncaughtException', h); });
  st.on('message', (ev) => { seq.push('m' + ev.data); if (ev.data === '1') throw new Error('x'); });
  await sleep(150); st.close(); s1.close(); uncaught.splice(0); show('W-14', seq);
};
C.errorReentry = async () => {
  // N-05 V-15 C-08: retryable error, L1 closes
  const d = await server((q, r) => { sse(r); r.end(); });
  let st = createEventStream(d.url, { retryMs: 50 }); let seq = [];
  st.on('error', (e) => { seq.push('E1 will=' + e.willReconnect); st.close(); });
  st.on('error', (e) => seq.push('E2 will=' + e.willReconnect + ' state=' + st.readyState));
  st.on('close', () => seq.push('close'));
  await sleep(250); show('N-05/V-15/C-08', { seq, reqs: d.reqs.length }); d.close();
  // N-01 C-03 fatal; error listener calls close() and throws
  const f = await server((q, r) => { r.writeHead(404); r.end(); });
  st = createEventStream(f.url); seq = [];
  st.on('error', (e) => { seq.push('E state=' + st.readyState); st.close(); throw new Error('fatal-throw'); });
  st.on('close', () => seq.push('close'));
  await sleep(150); show('N-01/C-03/N-11', { seq, uncaught: uncaught.splice(0) }); f.close();
  // N-11 no error listener
  const f2 = await server((q, r) => { r.writeHead(404); r.end(); });
  st = createEventStream(f2.url); seq = [];
  st.on('close', () => seq.push('close'));
  await sleep(150); show('N-11', { seq, uncaught: uncaught.splice(0) }); f2.close();
};
C.network = async () => {
  // P-01 refused (port from closed server)
  const tmp = await server(() => {}); const port = tmp.port; tmp.close(); await sleep(20);
  let st = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 100 }); let log = rec(st);
  await sleep(350); st.close();
  show('P-01/W-09', { n: log.filter((x) => x[0] === 'error').length, first: log[0] });
  // F-39 retryMs 0
  st = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 0 }); log = rec(st);
  await sleep(500); st.close();
  show('F-39 retryMs0 errors in 500ms', log.filter((x) => x[0] === 'error').length);
  // P-02 destroy before headers
  const p2 = await server((q, r) => { q.socket.destroy(); });
  st = createEventStream(p2.url, { retryMs: 100 }); log = rec(st);
  await sleep(150); st.close(); p2.close(); show('P-02', log.slice(0, 2));
  // P-03 N-12 reset mid-body
  const p3 = await server((q, r, n) => { sse(r); if (n === 1) { r.write('id: 1\ndata: a\n\nid: 2\ndata: b'); setTimeout(() => q.socket.destroy(), 30); } else r.write(':\n\n'); });
  st = createEventStream(p3.url, { retryMs: 50 }); log = rec(st);
  await sleep(250); st.close(); p3.close();
  show('P-03/N-12', { log: log.slice(0, 4).map((x) => x[0] + ':' + JSON.stringify(x[1])), lei2: p3.reqs[1]?.headers['last-event-id'] });
  // P-04 via client (clean end without trailing blank line)
  const p4 = await server((q, r, n) => { sse(r); r.end(n === 1 ? 'id: 1\ndata: a\n\nid: 2\ndata: b\n' : ''); });
  st = createEventStream(p4.url, { retryMs: 50 }); log = rec(st);
  await sleep(200); st.close(); p4.close();
  show('P-04 client', { msgs: log.filter((x) => x[0] === 'message').map((x) => x[1]), lei2: p4.reqs[1]?.headers['last-event-id'] });
  // P-16 headers then destroy
  const p16 = await server((q, r) => { sse(r); setTimeout(() => q.socket.destroy(), 30); });
  st = createEventStream(p16.url, { retryMs: 1000 }); log = rec(st);
  await sleep(200); st.close(); p16.close(); show('P-16', log.slice(0, 2));
  // P-12 end without chunk terminator (chunked) vs connection: close w/o length
  const p12 = await server((q, r) => { sse(r); r.write('data: a\n\n'); setTimeout(() => q.socket.end(), 30); });
  st = createEventStream(p12.url, { retryMs: 1000 }); log = rec(st);
  await sleep(200); st.close(); p12.close(); show('P-12 chunked, socket.end', log.slice(0, 3).map((x) => x[0] + ':' + JSON.stringify(x[1])));
};
C.permanent = async () => { // S-04 X-03 S-60 F-44 F-43 S-11 S-14
  for (const u of ['http://u:p@127.0.0.1:9/', 'http://127.0.0.1:6000/', 'http://127.0.0.1:0/']) {
    const st = createEventStream(u, { retryMs: 50 }); const log = rec(st);
    await sleep(300); st.close();
    show('perm ' + u, { nErr: log.filter((x) => x[0] === 'error').length, first: log[0]?.[1], state: 'still reconnecting until close' });
  }
  // F-44 fetch missing / F-43 swapped
  const s0 = await server((q, r) => { sse(r); r.end(); });
  const orig = globalThis.fetch;
  let st = createEventStream(s0.url, { retryMs: 50 }); let log = rec(st);
  await sleep(30);
  let calls = 0; globalThis.fetch = (...a) => { calls++; return orig(...a); };
  await sleep(200); st.close();
  show('F-43 swapped fetch used', { calls, reqs: s0.reqs.length });
  globalThis.fetch = undefined;
  st = createEventStream(s0.url, { retryMs: 50 }); log = rec(st);
  await sleep(200); st.close(); globalThis.fetch = orig;
  show('F-44 no fetch', { nErr: log.filter((x) => x[0] === 'error').length, first: log[0]?.[1] });
  s0.close();
};
C.overflow = async () => { // S-11 S-14 (control: 2147483647)
  const warn = []; process.on('warning', (w) => warn.push(w.name));
  for (const r of [2147483648, 2147483647]) {
    const s0 = await server((q, res) => { sse(res); res.end(); });
    const st = createEventStream(s0.url, { retryMs: r });
    await sleep(300); st.close(); s0.close();
    show('S-11 retryMs=' + r, { reqsIn300ms: s0.reqs.length, warn: warn.splice(0) });
  }
  for (const v of ['3000000000', '2147483647']) {
    const s0 = await server((q, res) => { sse(res); res.end(`retry: ${v}\n\n`); });
    const st = createEventStream(s0.url, { retryMs: 5000 });
    await sleep(300); st.close(); s0.close();
    show('S-14 retry:' + v, { reqsIn300ms: s0.reqs.length, warn: warn.splice(0) });
  }
};
C.misc = async () => { // V-14 F-29 N-24 S-15 F-27 V-25 S-05
  const { getEventListeners } = await import('node:events');
  const f = await server((q, r) => { r.writeHead(404); r.end(); });
  const ac = new AbortController();
  let st = createEventStream(f.url, { signal: ac.signal });
  await sleep(100);
  show('F-29 abort listeners after fatal', getEventListeners(ac.signal, 'abort').length); f.close();
  // S-15 retry: 0 → immediate reconnect; F-27 sync or next turn
  const z = await server((q, r) => { sse(r); r.end('retry: 0\n\n'); });
  st = createEventStream(z.url, { retryMs: 5000 });
  let syncFlag = 'none';
  st.on('error', () => { syncFlag = 'pending'; queueMicrotask(() => { if (syncFlag === 'pending') syncFlag = 'not-sync'; }); });
  await sleep(100); st.close(); z.close();
  show('S-15/F-27', { reqsIn100ms: z.reqs.length, syncFlag });
  // S-05 fragment
  const fr = await server((q, r) => { sse(r); r.end(); });
  st = createEventStream(fr.url + 'p#frag', { retryMs: 5000 });
  await sleep(80); st.close(); fr.close();
  show('S-05', { url: st.url, reqPath: fr.reqs[0]?.url });
  // N-24: close() after fetch resolved but before open emitted is hard; close right after creation
  const n = await server((q, r) => { sse(r); r.write('data: 1\n\n'); });
  st = createEventStream(n.url); const log = rec(st); st.close();
  await sleep(100); n.close();
  show('N-24/F-30', { log: log.map((x) => x[0]), reqs: n.reqs.length });
};

for (const [k, f] of Object.entries(C)) {
  if (only && only !== k) continue;
  try { await f(); } catch (e) { show(k, 'THREW ' + e.stack); }
}
show('uncaught leftover', uncaught);
process.exit(0);
