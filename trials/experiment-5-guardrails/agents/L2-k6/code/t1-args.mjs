// 引数の検査、on/off、同期の動き(サーバー不要のもの)
import { createEventStream, EventStreamParser, EventStreamError, show } from './lib.mjs';
import { getEventListeners } from 'node:events';

const U = 'http://127.0.0.1:9/';
const tryc = (f) => { try { const s = f(); s?.close?.(); return 'ok' + (s?.url ? ' url=' + s.url : ''); } catch (e) { return `${e.constructor.name}: ${e.message}`; } };

// S-01..S-03, S-06, S-55, S-60
for (const u of ['', '/events', 'ftp://x/', 'ws://x/', 'file:///x', 'data:text/plain,x', null, undefined, 5, { href: U }, ' http://127.0.0.1:9/ ', 'http://127.0.0.1:65536/', 'http://127.0.0.1:0/', 'http://u:p@127.0.0.1:9/', 'http://127.0.0.1:9/a#frag'])
  show('url ' + JSON.stringify(u), tryc(() => createEventStream(u)));
// F-01 URL オブジェクトの書き換え
{ const uo = new URL(U); const s = createEventStream(uo); uo.pathname = '/changed'; show('F-01', s.url); s.close(); }
// F-02 options null
show('F-02 null', tryc(() => createEventStream(U, null)));
// S-07..S-13, S-54
for (const r of [-1, NaN, Infinity, '3000', undefined, null, 2147483648, 1.5, -0, 0])
  show('retryMs ' + String(r) + (Object.is(r, -0) ? '(-0)' : ''), tryc(() => createEventStream(U, { retryMs: r })));
// S-40, S-41
show('S-40 signal null', tryc(() => createEventStream(U, { signal: null })));
show('S-41 signal-like', tryc(() => createEventStream(U, { signal: { aborted: false, addEventListener() {}, removeEventListener() {} } })));
// S-42
show('S-42 unknown keys', tryc(() => createEventStream(U, { method: 'POST', body: 'x', withCredentials: true })));
// S-33..S-36
for (const h of [5, 'abc', null, { 'bad name': 'x' }, { x: 'a\nb' }, [['a']], [['a', 'b', 'c']], { x: undefined }, { x: 5 }])
  show('headers ' + JSON.stringify(h), tryc(() => createEventStream(U, { headers: h })));
// S-38, V-23, N-13
{
  const s = createEventStream(U, { headers: { 'Last-Event-ID': 'a', 'last-event-id': 'b' } }); show('S-38', s.lastEventId); s.close();
  const h = new Headers(); h.append('Last-Event-ID', 'a'); h.append('Last-Event-ID', 'b');
  const s2 = createEventStream(U, { headers: h }); show('V-23', s2.lastEventId); s2.close();
  const s3 = createEventStream(U, { headers: { 'Last-Event-ID': '' } }); show('N-13 lastEventId', JSON.stringify(s3.lastEventId)); s3.close();
  const s4 = createEventStream(U, { headers: { 'last-event-id': 'abc' } }); show('V-24', s4.lastEventId); s4.close();
}
// on/off: F-03 F-04 F-05 S-47 S-57 N-20 F-47 X-02
{
  const s = createEventStream(U);
  const f = () => {};
  show('F-03 on(null)', tryc(() => { s.on('message', null); }));
  show('F-03 on(handleEvent)', tryc(() => { s.on('message', { handleEvent() {} }); }));
  show('F-04 off unregistered', tryc(() => { s.off('message', () => {}); }));
  show('F-05 off(foo)', tryc(() => { s.off('foo', f); }));
  show('S-47 on(Message)', tryc(() => { s.on('Message', f); }));
  show('S-47 off(Message)', tryc(() => { s.off('Message', f); }));
  show('N-20 on(foo)', tryc(() => { s.on('foo', f); }));
  for (const n of [undefined, Symbol('x'), 1]) {
    show('S-57 on(' + String(n) + ')', tryc(() => { s.on(n, f); }));
    show('S-57 off(' + String(n) + ')', tryc(() => { s.off(n, f); }));
  }
  for (const n of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    show('X-02 on(' + n + ')', tryc(() => { s.on(n, f); }));
    show('X-02 off(' + n + ')', tryc(() => { s.off(n, f); }));
  }
  show('F-47 chain', s.on('open', f).on('error', f).off('open', f) === s);
  // F-09
  for (const k of ['readyState', 'lastEventId', 'url']) {
    show('F-09 assign ' + k, tryc(() => { s[k] = 'zzz'; }) + ' now=' + s[k]);
  }
  s.close();
}
// F-06 F-07 C-16: 二重登録・別名
{
  const s = createEventStream(U);
  let n = 0; const f = () => n++;
  s.on('close', f).on('close', f); s.off('close', f); s.close(); show('F-06 after double on + one off, close calls', n);
  const s2 = createEventStream(U); let m = 0; const g = () => m++;
  s2.on('close', g).on('close', g); s2.close(); show('C-16 double on, close calls', m);
}
// F-30, W-12, V-13, N-22, F-29, F-38
{
  const ac = new AbortController(); ac.abort();
  const s = createEventStream(U, { signal: ac.signal });
  show('V-13 state right after create w/ aborted', s.readyState);
  const ev = []; s.on('close', () => ev.push('close:' + s.readyState)); s.on('error', () => ev.push('error'));
  await Promise.resolve();
  show('N-22 after microtask', ev);
  await new Promise((r) => setTimeout(r, 10));
  show('N-22 final', ev);

  const ac2 = new AbortController(); ac2.abort();
  const s2 = createEventStream(U, { signal: ac2.signal });
  const ev2 = []; s2.on('close', () => ev2.push('close'));
  s2.close(); ev2.push('after close()');
  await new Promise((r) => setTimeout(r, 10));
  show('W-12', ev2);

  const ac3 = new AbortController(); ac3.abort();
  const s3 = createEventStream(U, { signal: ac3.signal });
  await new Promise((r) => setTimeout(r, 10));
  let late = 0; s3.on('close', () => late++);
  await new Promise((r) => setTimeout(r, 10));
  show('W-13 late close listener calls', late + ' state=' + s3.readyState);

  // F-38 shared signal
  const ac4 = new AbortController();
  const a = createEventStream(U, { signal: ac4.signal, retryMs: 100000 });
  const b = createEventStream(U, { signal: ac4.signal, retryMs: 100000 });
  show('F-38 listeners before', getEventListeners(ac4.signal, 'abort').length);
  a.close();
  show('F-38 listeners after a.close', getEventListeners(ac4.signal, 'abort').length);
  ac4.abort();
  show('F-38 states', [a.readyState, b.readyState, getEventListeners(ac4.signal, 'abort').length]);
}
// F-49 signal.reason / F-12 / F-10 / F-11
{
  const e = new EventStreamError('network', 'm', { willReconnect: true });
  show('F-10/11/12', { name: e.name, hasStatus: 'status' in e, status: e.status, hasCause: 'cause' in e, inst: e instanceof Error });
}
// N-17 close() then abort
{
  const ac = new AbortController();
  const s = createEventStream(U, { signal: ac.signal });
  let n = 0; s.on('close', () => n++);
  s.close(); ac.abort(); s.close();
  show('N-17 close count', n);
}
// N-02 close() inside close listener; C-20 close listener throws
{
  const s = createEventStream(U);
  let n = 0; s.on('close', () => { n++; s.close(); });
  s.close(); show('N-02 close count', n);
  const s2 = createEventStream(U);
  const uncaught = []; process.on('uncaughtException', (e) => uncaught.push(e.message));
  let after = 0;
  s2.on('close', () => { throw new Error('boom-close'); });
  s2.on('close', () => after++);
  let threw = 'no';
  try { s2.close(); } catch { threw = 'yes'; }
  await new Promise((r) => setTimeout(r, 5));
  show('C-20/C-05', { threw, after, state: s2.readyState, uncaught });
}
// W-18 other abort listener registered earlier sees state
{
  const ac = new AbortController();
  let seen = '';
  let s;
  ac.signal.addEventListener('abort', () => { seen = s.readyState; });
  s = createEventStream(U, { signal: ac.signal, retryMs: 100000 });
  ac.abort();
  show('W-18 earlier listener sees', seen + ' final=' + s.readyState);
}
// X-05 parser end() then reuse; S-25..S-31 etc handled in t2
{
  const out = [];
  const p = new EventStreamParser({ onEvent: (e) => out.push(e), onLastEventId: (id) => out.push('id=' + id) });
  p.push(new TextEncoder().encode('id: 5\ndata: x'));
  p.end();
  p.push(new TextEncoder().encode('data: y\n\n'));
  show('X-05 parser reuse after end', out);
}
process.exit(0);
