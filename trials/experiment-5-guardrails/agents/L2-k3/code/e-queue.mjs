// 待ち行列の論理(偽の transport で確かめる)と、公開 API での対照
import { Q, createUploadQueueWith, defaultRetryDelay, buildUrl, server, sleep, log, record, within, bytes } from './lib.mjs';
const tick = () => new Promise((r) => setImmediate(r));

function fake() {
  const calls = [];
  const transport = (url, data, opts) => new Promise((resolve, reject) => {
    const c = { url: url.href, data, opts, resolve, reject, aborted: false };
    opts.signal.addEventListener('abort', () => { c.aborted = true; reject(new Q.UploadCancelledError()); });
    calls.push(c);
  });
  return { calls, transport, active: () => calls.filter((c) => !c.settled && !c.aborted) };
}
const E = (s) => Object.assign(new Error('x'), { code: s });
const mk = (o = {}, f = fake(), i = {}) => ({ f, q: createUploadQueueWith({ endpoint: 'http://h/up', ...o }, { transport: f.transport, retryDelay: () => 20, ...i }) });
const T = {};

T.cancelBasics = async () => {
  const { f, q } = mk({ concurrency: 1 });
  const ev = record(q);
  const a = q.add({ name: 'a', data: bytes(1) });
  const b = q.add({ name: 'b', data: bytes(1) });
  const c = q.add({ name: 'c', data: bytes(1) });
  // W-21: add 直後の同期 cancel
  const before = ev.length; const r = q.cancel(c);
  log('W-21/F-13', 'cancel queued returns', r, 'sync failed', JSON.stringify(ev.slice(before)), 'transport calls before tick', f.calls.length);
  await tick();
  // F-14 / F-18: 送信中 a を cancel
  const r2 = q.cancel(a);
  log('F-18', 'cancel active:', r2, 'calls right after cancel (sync)', f.calls.length, 'aborted', f.calls[0].aborted);
  await tick();
  log('F-18', 'calls after tick', f.calls.length, 'second is', f.calls[1]?.url);
  f.calls[0].resolve(); await tick();
  log('F-14/N-05', 'late resolve after cancel -> events', JSON.stringify(ev.filter((e) => e[1] === a.slice(0, 4) && e[0] !== 'progress')));
  log('F-16', 'second cancel', q.cancel(a), 'failed count for a', ev.filter((e) => e[0] === 'failed' && e[1] === a.slice(0, 4)).length);
  log('F-17', 'cancel(123)', q.cancel(123), 'cancel(undefined)', q.cancel(undefined), 'cancel({})', q.cancel({}), 'cancel("")', q.cancel(''));
  f.calls[1].reject(E('ECONNRESET')); await tick();
  // F-15 / F-42: 再送待ちの cancel
  const r3 = q.cancel(b);
  await sleep(60);
  log('F-15/F-42/V-22', 'cancel waiting', r3, 'calls total', f.calls.length, 'b failed', JSON.stringify(ev.filter((e) => e[0] === 'failed' && e[1] === b.slice(0, 4))), 'onIdle', await within(q.onIdle(), 50));
  const q2 = mk().q;
  log('S-49', 'cancel other queue id', q2.cancel(b), 'S-48', q2.cancel(''));
};

T.pauseResume = async () => {
  const { f, q } = mk({ concurrency: 1 });
  const ev = record(q);
  // W-20: add 直後の同期 pause
  q.add({ name: 'a', data: bytes(1) }); q.pause();
  await tick();
  log('W-20/F-87', 'paused after add: calls', f.calls.length, 'progress events', ev.length);
  // F-19: pause 2 回、resume 1 回
  q.pause(); q.resume();
  log('F-21', 'calls right after resume (sync)', f.calls.length);
  await tick();
  log('F-19', 'after pause x2 resume x1 calls', f.calls.length);
  // F-20 / W-15 / V-06 / V-21: 送信中に pause、失敗 → 再送待ち → 時間が過ぎても始めない
  q.pause();
  const b = q.add({ name: 'b', data: bytes(1) });
  f.calls[0].reject(E('ECONNRESET')); await tick();
  await sleep(60);
  log('W-15/F-20', 'paused; retry due passed: calls', f.calls.length, 'onIdle', await within(q.onIdle(), 30));
  q.resume(); await tick();
  log('V-06', 'after resume next call', f.calls[1]?.url, '(a=retry, b=added while paused)');
  f.calls[1].resolve(); await tick(); await tick();
  log('V-06', 'third call', f.calls[2]?.url);
  f.calls[2].resolve(); await tick();
  // F-22: pause→resume 同期で送信中に影響しない
  const c = q.add({ name: 'c', data: bytes(1) }); await tick();
  q.pause(); q.resume();
  log('F-22', 'active aborted?', f.calls[3].aborted);
  f.calls[3].resolve(); await q.onIdle();
  // V-21: pause 中に先頭で待つ間に試行回数を消費しない(retries 1 で、pause 中に戻り→resume→2 回目成功)
  const z = mk({ concurrency: 1, retries: 1 });
  const zev = record(z.q);
  z.q.add({ name: 'z', data: bytes(1) }); await tick();
  z.q.pause(); z.f.calls[0].reject(E('ECONNRESET')); await sleep(100);
  z.q.resume(); await tick();
  z.f.calls[1]?.resolve(); await tick();
  log('V-21', 'calls', z.f.calls.length, JSON.stringify(zev.filter((e) => e[0] !== 'progress')));
};

T.pauseCancel = async () => {
  const { f, q } = mk({ concurrency: 1 });
  const ev = record(q);
  const a = q.add({ name: 'a', data: bytes(1) }); q.add({ name: 'b', data: bytes(1) });
  await tick();
  q.pause();
  // N-07 / V-08
  log('N-07', 'cancel active while paused', q.cancel(a), 'aborted', f.calls[0].aborted);
  await tick();
  log('V-08', 'next started while paused?', f.calls.length);
  q.resume(); await tick();
  f.calls[1].reject(E('ECONNRESET')); q.pause(); await sleep(60);
  const bid = ev.find((e) => e[0] === 'progress' && e[1] !== a.slice(0, 4))[1];
  // N-06: pause 中に先頭に戻った再送を cancel
  const ids = [...new Set(ev.map((e) => e[1]))];
  const fullB = [...q._ids ?? []];
  log('N-06', 'cancel queued retry while paused -> see next line');
  // id を取り直す
  const c = mk({ concurrency: 1 });
  const cev = record(c.q);
  const x = c.q.add({ name: 'x', data: bytes(1) }); await tick();
  c.f.calls[0].reject(E('ECONNRESET')); c.q.pause(); await sleep(60);
  log('N-06', 'cancel', c.q.cancel(x), JSON.stringify(cev.filter((e) => e[0] === 'failed')), 'onIdle', await within(c.q.onIdle(), 30));
};

T.order = async () => {
  // V-05: 複数の再送が先頭に戻る順(A が先に失敗、B が後)
  const { f, q } = mk({ concurrency: 2 });
  q.add({ name: 'A', data: bytes(1) }); q.add({ name: 'B', data: bytes(1) });
  await tick();
  q.pause();
  f.calls[0].reject(E('X')); await sleep(5); f.calls[1].reject(E('X'));
  await sleep(80);
  q.resume(); await tick();
  log('V-05', 'restart order', f.calls.slice(2).map((c) => c.url.split('/').pop()).join(','), '(A failed first)');
  // 対照: concurrency 1 で A,B 両方が戻るのを待つ
  // F-58 / F-60 / N-11 / V-04
  const m = mk({ concurrency: 1 });
  m.q.add({ name: 'A', data: bytes(1) }); m.q.add({ name: 'B', data: bytes(1) }); m.q.add({ name: 'C', data: bytes(1) });
  await tick();
  m.f.calls[0].reject(E('X')); await tick();
  log('V-04', 'A waiting; started', m.f.calls.map((c) => c.url.split('/').pop()).join(','));
  await sleep(60);
  log('F-60/N-11', 'A due while B active; started', m.f.calls.map((c) => c.url.split('/').pop()).join(','));
  m.f.calls[1].resolve(); await tick(); await tick();
  log('F-60', 'after B done started', m.f.calls.map((c) => c.url.split('/').pop()).join(','));
  // F-58: 戻ったときに枠が空いていればすぐ
  const k = mk({ concurrency: 2 });
  k.q.add({ name: 'A', data: bytes(1) }); await tick();
  k.f.calls[0].reject(E('X')); await sleep(60);
  log('F-58', 'free slot: retry started', k.f.calls.length);
  // V-21 / W-16 / S-39: 試行回数
  for (const retries of [0, 2]) {
    const r = mk({ retries });
    const rev = record(r.q);
    r.q.add({ name: 'r', data: bytes(1) });
    for (let i = 0; i < 6; i++) { await sleep(40); r.f.calls.at(-1)?.settled || (r.f.calls.at(-1) && (r.f.calls.at(-1).settled = true, r.f.calls.at(-1).reject(E('E' + i)))); }
    await sleep(50);
    log('W-16/S-39', `retries=${retries} attempts`, r.f.calls.length, JSON.stringify(rev.filter((e) => e[0] === 'failed')));
  }
};

T.delays = async () => {
  log('V-20/F-61/S-51', [1, 2, 3, 4, 5, 6, 7, 8, 50, 1100, 5000].map((a) => `${a}:${defaultRetryDelay(a)}`).join(' '));
  // 実際の待ち時間(公開 API、500 を返すサーバー、retries 4)
  const s = await server((req, res) => { res.statusCode = 503; res.end(); });
  const q = Q.createUploadQueue({ endpoint: s.endpoint, retries: 4 });
  const times = [];
  q.on('progress', (e) => { if (e.sent === 0) times.push(Date.now()); });
  q.add({ name: 'f', data: bytes(1) });
  await q.onIdle();
  log('V-20/P-13', 'gaps(ms)', times.slice(1).map((t, i) => t - times[i]).join(','), 'reqs', s.reqs.length);
  await s.close();
};

T.listeners = async () => {
  const { f, q } = mk();
  const out = [];
  const errs = [];
  process.on('uncaughtException', (e) => errs.push(e.message));
  // C-13 / N-14 / N-15 / F-24 / F-29 / C-10 / V-14 / V-15 / C-06
  const l1 = function (e) { out.push('l1:' + (this === undefined ? 'this=undef' : typeof this)); e.mut = 1; throw new Error('boom1'); };
  const l2 = (e) => { out.push('l2 sees mut=' + e.mut); throw new Error('boom2'); };
  const late = () => out.push('late');
  const l3 = () => { out.push('l3'); q.off('progress', l4); q.on('progress', late); q.off('progress', l3); };
  const l4 = () => out.push('l4');
  q.on('progress', l1).on('progress', l1).on('progress', l2).on('progress', l3).on('progress', l4);
  const r = q.add({ name: 'a', data: bytes(1) });
  await tick(); await tick();
  log('LISTENERS', out.join(' | '), 'uncaught:', errs.join(','));
  // F-25 / F-26 / F-27 / S-50
  const t = (fn) => { try { fn(); return 'ok'; } catch (e) { return e.constructor.name; } };
  log('F-25/26/27/S-50', 'off unregistered', t(() => q.off('done', () => {})), "off('x')", t(() => q.off('x', () => {})), "on('error')", t(() => q.on('error', () => {})), "on('Done')", t(() => q.on('Done', () => {})), "on('')", t(() => q.on('', () => {})), 'on returns queue', q.on('done', () => {}) === q);
  // F-23: 関数でない listener
  log('F-23', "on('done', 123)", t(() => q.on('done', 123)), "on('progress', null)", t(() => q.on('failed', null)));
};

T.reentry = async () => {
  // C-03 / C-17 / C-11 / C-12 / N-03 / C-16
  const { f, q } = mk({ concurrency: 1 });
  const ev = [];
  let a;
  q.on('progress', (e) => {
    ev.push(['p', e.id === a ? 'a' : 'o', e.sent]);
    if (e.id === a && e.sent === 0) {
      const r = q.cancel(a); ev.push(['cancel-in-progress', r]);
      const n = q.add({ name: 'n', data: bytes(1) }); ev.push(['added-in-listener']);
    }
  });
  q.on('failed', (e) => ev.push(['f', e.id === a ? 'a' : 'o', e.error.name]));
  a = q.add({ name: 'a', data: bytes(1) });
  // C-16: add の後に on
  let first = null; q.on('progress', (e) => { first ??= e.sent; });
  await tick(); await tick();
  log('C-03/N-03/C-16', JSON.stringify(ev), 'transport calls', f.calls.map((c) => c.url.split('/').pop()).join(), 'late-on got first progress', first);
  // C-17: progress リスナーで pause しても送信は続く
  const p = mk({ concurrency: 2 });
  const pev = record(p.q);
  p.q.on('progress', () => p.q.pause());
  p.q.add({ name: 'x', data: bytes(1) }); p.q.add({ name: 'y', data: bytes(1) });
  await tick();
  log('C-17/C-11', 'calls after pause in first progress', p.f.calls.length, 'aborted', p.f.calls[0]?.aborted);
  p.f.calls[0].resolve(); await tick();
  log('F-83', JSON.stringify(pev.filter((e) => e[0] === 'done').length), 'done while paused');
};

T.doneListeners = async () => {
  // F-59 / V-07 / C-04 / F-67 / F-66 / C-14 / V-17 / N-12
  const { f, q } = mk({ concurrency: 1 });
  const out = [];
  let a;
  q.on('done', (e) => {
    out.push('done; calls=' + f.calls.length);
    if (e.id === a) { out.push('cancel self=' + q.cancel(a)); q.pause(); throw new Error('done-throw'); }
  });
  process.on('uncaughtException', () => {});
  a = q.add({ name: 'a', data: bytes(1) }); q.add({ name: 'b', data: bytes(1) });
  await tick();
  f.calls[0].resolve(); await tick(); await tick();
  log('F-59/V-07/C-04/C-14', out.join(' | '), 'calls after', f.calls.length);
  q.resume(); await tick();
  log('C-14', 'after resume calls', f.calls.length);
  // F-67 / F-66: 最後の done リスナーの中で onIdle
  const m = mk();
  const seq = [];
  m.q.on('done', () => { seq.push('done-listener'); m.q.onIdle().then(() => seq.push('inner-onIdle')); });
  m.q.add({ name: 'z', data: bytes(1) });
  m.q.onIdle().then(() => seq.push('outer-onIdle'));
  await tick(); m.f.calls[0].resolve(); await tick(); await tick();
  log('F-66/F-67', seq.join(' -> '));
  // F-68
  const p1 = m.q.onIdle(), p2 = m.q.onIdle();
  log('F-68', 'same promise?', p1 === p2);
  // V-17 / V-18 / C-18 / V-23
  const v = mk({ retries: 0 });
  let added = 0; let st = 'pending';
  v.q.on('failed', (e) => { if (added++ < 1) v.q.add({ name: 'again', data: bytes(1) }); });
  const x = v.q.add({ name: 'x', data: bytes(1) });
  v.q.onIdle().then(() => { st = 'resolved'; });
  await tick(); v.q.cancel(x); await tick(); await tick();
  log('V-18/C-18', 'onIdle after cancel+readd', st, 'calls', v.f.calls.map((c) => c.url.split('/').pop()).join());
  v.f.calls.at(-1).resolve(); await tick(); await tick();
  log('V-18', 'after readd done', st);
  // N-12: done リスナーで resume/add を繰り返しても枠を超えないか(concurrency 2)
  const n = mk({ concurrency: 2 });
  let maxActive = 0;
  const live = new Set();
  const tr = n.f.transport;
  n.q.on('progress', (e) => { if (e.sent === 0) { live.add(e.id); maxActive = Math.max(maxActive, live.size); } });
  n.q.on('done', (e) => { live.delete(e.id); n.q.pause(); n.q.resume(); n.q.add({ name: 'k', data: bytes(1) }); });
  n.q.on('failed', (e) => live.delete(e.id));
  for (let i = 0; i < 4; i++) n.q.add({ name: 'i' + i, data: bytes(1) });
  for (let i = 0; i < 20; i++) { await tick(); for (const c of n.f.calls) if (!c.settled) { c.settled = true; c.resolve(); break; } }
  log('N-12', 'max concurrent starts', maxActive, 'calls', n.f.calls.length);
};

T.idle = async () => {
  const { f, q } = mk({ concurrency: 1 });
  log('F-65', 'fresh onIdle', await within(q.onIdle(), 10));
  // F-70: pause 中で送信中だけ
  q.add({ name: 'a', data: bytes(1) }); await tick(); q.pause();
  const p = q.onIdle();
  f.calls[0].resolve();
  log('F-70', 'paused, active done -> onIdle', await within(p, 50));
  // F-71 / W-26
  q.add({ name: 'b', data: bytes(1) }); q.resume(); await tick(); q.pause();
  f.calls[1].reject(E('X'));
  log('F-71', 'paused, active->waiting: onIdle', await within(q.onIdle(), 100));
  q.resume();
  await sleep(40); f.calls[2].resolve();
  log('F-71', 'after resume', await within(q.onIdle(), 100));
  const w = mk({}, fake(), { retryDelay: () => 200 });
  w.q.add({ name: 'w', data: bytes(1) }); await tick(); w.f.calls[0].reject(E('X'));
  log('W-26', 'only waiting: onIdle', await within(w.q.onIdle(), 50));
  // W-19
  const z = mk(); z.q.pause(); const zid = z.q.add({ name: 'z', data: bytes(1) });
  log('W-19', 'paused with queued: onIdle(300ms)', await within(z.q.onIdle(), 300));
  z.q.cancel(zid);
  log('W-19', 'after cancel', await within(z.q.onIdle(), 10));
  // V-16: 0 になった直後に同期で add
  const v = mk(); const vid = v.q.add({ name: 'v', data: bytes(1) });
  let st = 'pending'; v.q.onIdle().then(() => { st = 'resolved'; });
  v.q.cancel(vid); v.q.add({ name: 'w', data: bytes(1) });
  await tick();
  log('V-16', 'cancel then sync add: earlier onIdle', st);
  // W-25: 最後の送信中を cancel
  const u = mk(); const uid = u.q.add({ name: 'u', data: bytes(1) }); await tick();
  const up = u.q.onIdle(); u.q.cancel(uid);
  log('W-25', 'cancel last active: onIdle', await within(up, 5));
  // N-08: リスナーの例外で onIdle は reject しない
  const n = mk(); process.on('uncaughtException', () => {});
  n.q.on('done', () => { throw new Error('x'); }); n.q.add({ name: 'n', data: bytes(1) }); await tick(); n.f.calls[0].resolve();
  log('N-08', await n.q.onIdle().then(() => 'resolved', () => 'rejected'));
};

T.syncThrowTransport = async () => {
  // F-47: transport が同期で投げる(包む仕組みの内側)
  const calls = [];
  const q = createUploadQueueWith({ endpoint: 'http://h/up', retries: 2 }, { transport: () => { calls.push(1); throw new TypeError('sync'); }, retryDelay: () => 5 });
  const ev = record(q);
  q.add({ name: 'a', data: bytes(1) });
  log('F-47', 'onIdle', await within(q.onIdle(), 1000), 'attempts', calls.length, JSON.stringify(ev.filter((e) => e[0] === 'failed')));
  // W-18: retryDelay が投げる(内部の想定外の例外)
  const q2 = createUploadQueueWith({ endpoint: 'http://h/up' }, { transport: () => Promise.reject(new Error('net')), retryDelay: () => { throw new Error('internal'); } });
  const un = []; process.on('unhandledRejection', (e) => un.push(e.message));
  q2.add({ name: 'a', data: bytes(1) });
  log('W-18', 'onIdle', await within(q2.onIdle(), 300), 'unhandledRejection', un.join());
};

T.urls = async () => {
  const u = (ep, n) => buildUrl(new URL(ep), n).href;
  log('URL', [
    ['N-20', u('https://h/up//', 'a')], ['N-21', u('https://h', 'a')], ['N-22', u('https://h/up/?t=1', 'a')], ['S-10', u('https://h/up?t=1#x', 'a')],
    ['N-19', u('https://h/up?', 'a')], ['N-17', u('https://h/a/../up', 'a')], ['S-11', u('https://h/a%20b/c%2Fd', 'x')], ['S-55', u('https://h/up/file.txt', 'a')],
    ['N-16', u('https://h/up', '%2e%2e')], ['N-18', u('https://h/up', 'a#b')], ['N-26', u('https://h/up', 'a\r\nb?c')], ['S-54', u('https://h/up', '%2F%')],
    ['S-17', u('https://h/up', 'a/b.txt')], ['S-15', u('https://h/up', '...')], ['S-16', u('https://h/up', ' ')], ['S-05', u(' https://h/up ', 'a')], ['S-06', u('HTTPS://H/up', 'a')],
  ].map(([k, v]) => `${k}=${v}`).join('  '));
};

T.validation = async () => {
  const t = (fn) => { try { const r = fn(); return 'ok' + (typeof r === 'string' ? '' : ''); } catch (e) { return e.constructor.name; } };
  const C = Q.createUploadQueue; const ep = 'http://h/up';
  const rows = {
    'F-01 none': () => C(), 'F-01 null': () => C(null), 'F-01 num': () => C(5), 'F-02 no endpoint': () => C({}),
    'F-03 extra key': () => C({ endpoint: ep, timeout: 1 }), 'F-04 conc undef': () => C({ endpoint: ep, concurrency: undefined }),
    'S-01 empty': () => C({ endpoint: '' }), 'S-02 relative': () => C({ endpoint: '/upload' }), 'S-03 ftp': () => C({ endpoint: 'ftp://h/' }), 'S-03 file': () => C({ endpoint: 'file:///tmp' }),
    'S-04 URL obj': () => C({ endpoint: new URL(ep) }), 'S-05 spaces': () => C({ endpoint: '  http://h/up  ' }), 'S-06 upper': () => C({ endpoint: 'HTTPS://h/up' }), 'S-07 port': () => C({ endpoint: 'http://h:70000/' }),
    'S-30 c0': () => C({ endpoint: ep, concurrency: 0 }), 'S-31 c-1': () => C({ endpoint: ep, concurrency: -1 }), 'S-32 c1.5': () => C({ endpoint: ep, concurrency: 1.5 }), 'S-33/34 cNaN': () => C({ endpoint: ep, concurrency: NaN }),
    'S-35 cInf': () => C({ endpoint: ep, concurrency: Infinity }), 'S-36 cBig': () => C({ endpoint: ep, concurrency: Number.MAX_SAFE_INTEGER }), 'S-37 c"2"': () => C({ endpoint: ep, concurrency: '2' }), 'S-38 cnull': () => C({ endpoint: ep, concurrency: null }),
    'S-39 r0': () => C({ endpoint: ep, retries: 0 }), 'S-40 r-1': () => C({ endpoint: ep, retries: -1 }), 'S-41 r0.5': () => C({ endpoint: ep, retries: 0.5 }), 'S-42 rNaN': () => C({ endpoint: ep, retries: NaN }),
    'S-43 rInf': () => C({ endpoint: ep, retries: Infinity }), 'S-44 rBig': () => C({ endpoint: ep, retries: Number.MAX_SAFE_INTEGER }), 'S-45 r"3"': () => C({ endpoint: ep, retries: '3' }), 'S-45 rnull': () => C({ endpoint: ep, retries: null }),
  };
  log('VALID-opts', Object.entries(rows).map(([k, f]) => `${k}:${t(f)}`).join('  '));
  const q = C({ endpoint: ep }); q.pause();
  const vm = await import('node:vm');
  const sab = new Uint8Array(new SharedArrayBuffer(4));
  const det = new Uint8Array(8); det.buffer.transfer();
  const add = {
    'F-09 none': () => q.add(), 'F-09 null': () => q.add(null), 'F-10 extra': () => q.add({ name: 'a', data: bytes(1), x: 1 }), 'S-12 empty': () => q.add({ name: '', data: bytes(1) }),
    'S-13 .': () => q.add({ name: '.', data: bytes(1) }), 'S-14 ..': () => q.add({ name: '..', data: bytes(1) }), 'S-15 ...': () => q.add({ name: '...', data: bytes(1) }), 'S-16 sp': () => q.add({ name: ' ', data: bytes(1) }),
    'S-18 lone': () => q.add({ name: 'a\uD800', data: bytes(1) }), 'S-20 num': () => q.add({ name: 1, data: bytes(1) }), 'S-20 undef': () => q.add({ data: bytes(1) }), 'S-21 String': () => q.add({ name: new String('a'), data: bytes(1) }),
    'S-22 AB': () => q.add({ name: 'a', data: new ArrayBuffer(1) }), 'S-22 DV': () => q.add({ name: 'a', data: new DataView(new ArrayBuffer(1)) }), 'S-22 str': () => q.add({ name: 'a', data: 'x' }), 'S-22 arr': () => q.add({ name: 'a', data: [1] }),
    'S-23 Buffer': () => q.add({ name: 'a', data: Buffer.from('x') }), 'S-24 clamped': () => q.add({ name: 'a', data: new Uint8ClampedArray(1) }), 'S-24 int8': () => q.add({ name: 'a', data: new Int8Array(1) }),
    'S-25 realm': () => q.add({ name: 'a', data: vm.runInNewContext('new Uint8Array(1)') }), 'S-28 detached': () => q.add({ name: 'a', data: det }), 'S-29 SAB': () => q.add({ name: 'a', data: sab }),
  };
  const before = q.onIdle;
  log('VALID-add', Object.entries(add).map(([k, f]) => `${k}:${t(f)}`).join('  '));
  // F-12 / N-02: 例外の後も状態を壊さない
  const s = await server();
  const q2 = C({ endpoint: s.endpoint });
  const ev = record(q2);
  q2.add({ name: 'ok', data: bytes(3) });
  try { q2.add({ name: '..', data: bytes(1) }); } catch {}
  try { q2.add({ name: 'x\uDC00', data: bytes(1) }); } catch {}
  await q2.onIdle();
  log('F-12/N-02', 'reqs', s.reqs.map((r) => r.url).join(), 'events', ev.length, 'done', ev.filter((e) => e[0] === 'done').length);
  // F-05: 作成後に options を書き換える
  const opts = { endpoint: s.endpoint, concurrency: 1 };
  const q3 = C(opts); opts.concurrency = 5; opts.endpoint = 'http://nowhere.invalid/';
  q3.add({ name: 'o', data: bytes(1) }); await q3.onIdle();
  log('F-05', 'after mutate: sent to', s.reqs.at(-1).url);
  // F-08 / S-52: 同じ data を 2 回、同じ name を 2 回
  const d = bytes(5); const i1 = q3.add({ name: 'same', data: d }); const i2 = q3.add({ name: 'same', data: d }); await q3.onIdle();
  log('F-08/S-52', 'ids differ', i1 !== i2, 'reqs for same', s.reqs.filter((r) => r.url.endsWith('/same')).length);
  // S-29 / S-28 実際に送る
  const d2 = new Uint8Array(8); d2.buffer.transfer();
  const ev3 = record(q3);
  q3.add({ name: 'sab', data: new Uint8Array(new SharedArrayBuffer(4)).fill(7) }); q3.add({ name: 'det', data: d2 });
  await within(q3.onIdle(), 3000);
  log('S-29/S-28', JSON.stringify(ev3.filter((e) => e[0] !== 'progress')), 'bodies', s.reqs.slice(-2).map((r) => r.url.split('/').pop() + ':' + r.body.length).join());
  // F-49 / F-50
  const errs = [new Q.UploadHttpError(500), new Q.UploadTimeoutError(1), new Q.UploadCancelledError()];
  log('F-49/F-50', errs.map((e) => `${e.name} instanceofError=${e instanceof Error} msg="${e.message}"`).join(' ; '), 'cancel instanceof', errs[2] instanceof Q.UploadCancelledError);
  log('N-28', 'index exports', Object.keys(Q).join(','));
  await s.close();
};

T.data = async () => {
  // V-10: 試行の合間に data を書き換える
  let n = 0;
  const s = await server((req, res, body) => { n++; res.statusCode = n === 1 ? 500 : 200; res.end(); });
  const q = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 50 });
  const d = new Uint8Array([1, 1, 1, 1]);
  q.on('failed', () => {});
  q.add({ name: 'm', data: d });
  await sleep(25); d.fill(9);
  await q.onIdle();
  log('V-10', 'bodies', s.reqs.map((r) => [...r.body].join('')).join(' / '));
  await s.close();
  // V-11 / V-13: 送信中に ArrayBuffer を切り離す
  let m = 0;
  const s2 = await server((req, res) => {
    m++; const len = req.headers['content-length']; let got = 0;
    req.on('data', (c) => { got += c.length; });
    req.on('end', () => { res.end('ok'); log('V-11', `req#${m} content-length=${len} got=${got}`); });
  }, { raw: true });
  const q2 = createUploadQueueWith({ endpoint: s2.endpoint }, { timeoutMs: 500, retryDelay: () => 10 });
  const ev = record(q2);
  const big = new Uint8Array(8 * 1024 * 1024);
  q2.add({ name: 'det', data: big });
  let detached = false;
  q2.on('progress', (e) => { if (!detached && e.sent >= 65536) { detached = true; big.buffer.transfer(); } });
  const r = await within(q2.onIdle(), 5000);
  log('V-11', 'onIdle', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress')), 'progress tail', JSON.stringify(ev.filter((e) => e[0] === 'progress').slice(-3)));
  await s2.close();
  // V-12: resizable ArrayBuffer を送信中に縮める
  const s3 = await server((req, res) => {
    let got = 0; req.on('data', (c) => { got += c.length; });
    req.on('end', () => { res.end('ok'); log('V-12', `content-length=${req.headers['content-length']} got=${got}`); });
  }, { raw: true });
  const q3 = createUploadQueueWith({ endpoint: s3.endpoint }, { timeoutMs: 500, retryDelay: () => 10 });
  const ev3 = record(q3);
  const rab = new ArrayBuffer(4 * 1024 * 1024, { maxByteLength: 8 * 1024 * 1024 });
  const view = new Uint8Array(rab);
  q3.add({ name: 'rab', data: view });
  let shrunk = false;
  q3.on('progress', (e) => { if (!shrunk && e.sent >= 65536) { shrunk = true; rab.resize(1000); } });
  log('V-12', 'onIdle', await within(q3.onIdle(), 5000), JSON.stringify(ev3.filter((e) => e[0] !== 'progress')));
  await s3.close();
};

const only = process.argv[2];
for (const [k, f] of Object.entries(T)) {
  if (only && !only.split(',').includes(k)) continue;
  try { await f(); } catch (e) { log(k, 'THREW', e?.stack ?? e); }
}
process.exit(0);
