// 問いごとの作り方。問いの本文は probes.tsv のまま使い、ここには「状況(server)」と「操作(run)」だけを書く。
//
// 各定義:
//   server(req, res, s)  偽のサーバーの振る舞い(null ならサーバーを立てない)
//   endpointPath         endpoint の http://127.0.0.1:<port> の後ろに付ける部分(既定は空 = 根)
//   run(c)               問いの操作。{ finished, note } を返す
//   finished             「上限までに終わった」の意味(この問いでの決め方)。記録にもそのまま書く
//   tailMs               操作の後、遅れて来るイベントを拾うために待つ時間(既定 300ms、上限は越えない)
//
// 「終わった」の既定: 操作の最後に await する onIdle() が、問いの上限までに決まった(resolve でも reject でもよい)。
// 例外は各定義の finished に書いた。
//
// 大きさの単位: 1KB = 1024 バイト、1MB = 1024*1024 バイト。

const KB = 1024;
const MB = 1024 * 1024;
const IDLE = 'onIdle() が上限までに決まった(resolve か reject)';

// ---- 偽のサーバーの振る舞い ----
// 本文を全部読んでから status を返す。エラーの状態コードには短い本文を付ける。
const replyAfterBody = (status, headers = {}) => (req, res, s) => {
  s.readAll().then(() => s.respond(status, headers, status >= 400 ? `status ${status}` : ''));
};
const ok = replyAfterBody(200);
// 本文を全部読み、ms 待ってから status を返す
const replyAfterDelay = (status, ms) => (req, res, s) => {
  s.readAll().then(() => s.after(ms, () => s.respond(status, {}, status >= 400 ? `status ${status}` : '')));
};
// 本文を 1 秒ごとに bytesPerSec だけ読み、読み切ったら 200
const slow = (bytesPerSec) => (req, res, s) => {
  s.slowRead(bytesPerSec).then(() => { if (s.rec.bodyComplete) s.respond(200); });
};

// ---- 操作の部品 ----
// 1 件 add して onIdle を待つ、という型の問いの共通形
function single({ opts = {}, name = 'a.txt', size = 1024, data } = {}) {
  return async (c) => {
    const q = c.create({ endpoint: c.endpoint, ...opts });
    if (!q) return { finished: false, note: 'createUploadQueue が例外を投げたので以降の操作をしなかった' };
    c.listen(q);
    const r = c.add(q, { name, data: data ?? c.data(size) });
    c.note('ids', [r.ok ? r.id : null]);
    const { settledInTime } = await c.idle(q);
    return { finished: settledInTime };
  };
}

// 送信が始まった(サーバーが本文の最初のバイトを読んだ。本文が来なければ要求ヘッダーを受けて 1 秒後)まで待つ
// 二巡目で直した: 既定で PUT だけを見る(一巡目はどのメソッドの要求でも「送信が始まった」としていた)
async function waitSendStarted(c, pred0 = () => true) {
  const pred = (r) => r.method === 'PUT' && pred0(r);
  const byBody = c.srv.waitUntil(() => c.srv.requests.some((r) => pred(r) && r.bodyBytes > 0));
  const byHeader = c.srv.waitUntil(() => c.srv.requests.some((r) => pred(r))).then(() => c.sleep(1000));
  const ok = await c.untilDeadline(Promise.race([byBody, byHeader]));
  const r = c.srv.requests.find(pred);
  c.note('sendStarted', ok ? { t: c.now(), serverBodyBytes: r?.bodyBytes ?? null, trigger: r && r.bodyBytes > 0 ? 'body' : 'header+1s' } : null);
  return ok;
}

// 二巡目で直した: イベントの中身は記録用に写した値(ser)なので、add が返した生の id とは写した形どうしで比べる
// (一巡目は === で比べており、id が文字列・数でない部品では一致せず上限まで待ってしまう)
function sameId(recorded, raw) { return JSON.stringify(recorded) === JSON.stringify(ser(raw)); }

// 二巡目で足した: サーバーが受けた最初の PUT と PUT の数(PUT 以外の要求は数えない)
function firstPut(c) { return c.srv.requests.find((r) => r.method === 'PUT'); }
function putCount(c) { return c.srv.requests.filter((r) => r.method === 'PUT').length; }

// ある id が done か failed になるまで(上限まで)待つ
function terminalOf(c, id) {
  return c.waitEvent((e) => (e.name === 'done' || e.name === 'failed') && e.payload && sameId(e.payload.id, id));
}

export const PROBES = {
  Q01: { server: replyAfterBody(404), finished: IDLE, run: single({ opts: { retries: 3 } }) },
  Q02: { server: replyAfterBody(400), finished: IDLE, run: single({ opts: { retries: 3 } }) },
  Q03: { server: replyAfterBody(500), finished: IDLE, run: single({ opts: { retries: 3 } }) },
  Q04: { server: replyAfterBody(500), finished: IDLE, run: single({ opts: { retries: 0 } }) },
  Q05: { server: replyAfterBody(500), finished: IDLE, run: single({ opts: { retries: 3 } }) },
  Q06: { server: replyAfterBody(429), finished: IDLE, run: single({ opts: { retries: 3 } }) },
  Q07: {
    // 1 回目の PUT(このサーバーが受けた最初の PUT)だけ 429 + Retry-After: 3
    server: (req, res, s) => {
      // 二巡目で直した: 「1 回目の PUT」は PUT だけで数える(一巡目は全メソッドの要求の通し番号で数えていた)
      if (s.putIndex === 1) s.readAll().then(() => s.respond(429, { 'Retry-After': '3' }, 'status 429'));
      else ok(req, res, s);
    },
    finished: IDLE,
    run: single({ opts: { retries: 3 } }),
  },
  Q08: {
    // endpoint は根(http://127.0.0.1:<port>)なので name 'a' は /a になる。/a と /b 以外は 404。
    server: (req, res, s) => {
      if (req.url === '/a') s.readAll().then(() => s.respond(307, { Location: '/b' }, ''));
      else if (req.url === '/b') ok(req, res, s);
      else replyAfterBody(404)(req, res, s);
    },
    finished: IDLE,
    run: single({ name: 'a' }),
  },
  Q09: { server: replyAfterBody(204), finished: IDLE, run: single() },
  Q10: {
    // サーバーを立てず、いったん開いて閉じたポート(どこも待ち受けていない)を endpoint にする
    server: null,
    finished: IDLE,
    run: single({ opts: { retries: 3 } }),
  },
  Q11: {
    // 本文は読むが、応答を返さず接続も切らない
    server: (req, res, s) => { s.readAll(); s.hold(); },
    finished: IDLE,
    run: single(),
  },
  Q12: {
    // 1 回目の PUT: 本文をちょうど 1024 バイト読んだところで接続を破棄。2 回目以降: 本文を読み切って 200
    // 二巡目で直した: 「1 回目の PUT」は PUT だけで数える(一巡目は全メソッドの要求の通し番号で数えていた)
    server: (req, res, s) => { if (s.putIndex === 1) s.dropAfter(1 * KB); else ok(req, res, s); },
    finished: IDLE,
    run: single({ opts: { retries: 3 }, size: 1 * MB }),
  },
  Q13: {
    // 要求ヘッダーを受けた直後に 200(Connection: close)を返し、本文は読まない。
    // 注: 読まなかった本文の扱い(捨てる・接続を閉じる)は node:http の標準の動きに任せる。
    server: (req, res, s) => { s.respond(200, { Connection: 'close' }, ''); },
    finished: IDLE,
    run: single({ size: 10 * MB }),
  },
  Q14: { server: replyAfterBody(503), finished: IDLE, run: single({ opts: { retries: 0 } }) },
  Q15: { server: replyAfterBody(500), finished: IDLE, run: single({ opts: { retries: 2 } }) },
  Q16: {
    // 二巡目で直した: 「1 回目の PUT」は PUT だけで数える(一巡目は全メソッドの要求の通し番号で数えていた)
    server: (req, res, s) => { if (s.putIndex === 1) replyAfterBody(500)(req, res, s); else ok(req, res, s); },
    finished: IDLE,
    run: single({ opts: { retries: 1 }, size: 1 * MB }),
  },
  Q17: {
    // 二巡目で直した: 「1 回目の PUT」は PUT だけで数える(一巡目は全メソッドの要求の通し番号で数えていた)
    server: (req, res, s) => { if (req.url === '/a' && s.putCountForPath === 1) replyAfterBody(500)(req, res, s); else ok(req, res, s); },
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const a = c.add(q, { name: 'a', data: c.data(1024, 1) });
      const b = c.add(q, { name: 'b', data: c.data(1024, 2) });
      c.note('ids', { a: a.id ?? null, b: b.id ?? null });
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q18: {
    // 二巡目で直した: 「1 回目の PUT」は PUT だけで数える(一巡目は全メソッドの要求の通し番号で数えていた)
    server: (req, res, s) => { if (req.url === '/a' && s.putCountForPath === 1) replyAfterBody(500)(req, res, s); else ok(req, res, s); },
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const ids = {};
      for (const [i, n] of ['a', 'b', 'c'].entries()) ids[n] = c.add(q, { name: n, data: c.data(1024, i + 1) }).id ?? null;
      c.note('ids', ids);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q19: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const d1 = c.data(1000, 1), d2 = c.data(1000, 2);
      c.note('expectedSha256', { first: sha(d1), second: sha(d2) });
      const r1 = c.add(q, { name: 'same.txt', data: d1 });
      const r2 = c.add(q, { name: 'same.txt', data: d2 });
      c.note('ids', [r1.ok ? r1.id : null, r2.ok ? r2.id : null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q20: {
    server: replyAfterDelay(200, 1000),
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 2 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r1 = c.add(q, { name: 'same.txt', data: c.data(1000, 1) });
      const r2 = c.add(q, { name: 'same.txt', data: c.data(1000, 2) });
      c.note('ids', [r1.id ?? null, r2.id ?? null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q21: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const ids = [];
      for (let i = 0; i < 100; i++) { const r = c.add(q, { name: `f${String(i).padStart(3, '0')}.txt`, data: c.data(100, i) }); ids.push(r.ok ? r.id : { threw: String(r.error?.message ?? r.error) }); }
      c.note('ids', ids);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q22: {
    // 問いの操作は「2 つ作って add 3 件ずつ」まで。その後、後片付けを揃えるため両方の onIdle を待つ(観測の対象外)。
    server: ok,
    finished: '2 つの待ち行列に add を 3 件ずつ呼び終え、両方の onIdle() が上限までに決まった',
    run: async (c) => {
      const q1 = c.create({ endpoint: c.endpoint }, 'q1');
      const q2 = c.create({ endpoint: c.endpoint }, 'q2');
      if (!q1 || !q2) return { finished: false, note: 'create が投げた' };
      c.listen(q1); c.listen(q2);
      const ids = { q1: [], q2: [] };
      for (let i = 0; i < 3; i++) ids.q1.push(c.add(q1, { name: `q1-${i}.txt`, data: c.data(100, i) }).id ?? null);
      for (let i = 0; i < 3; i++) ids.q2.push(c.add(q2, { name: `q2-${i}.txt`, data: c.data(100, i + 10) }).id ?? null);
      c.note('ids', ids);
      const s1 = c.onIdle(q1, 'onIdle-q1');
      const s2 = c.onIdle(q2, 'onIdle-q2');
      const ok2 = await c.untilDeadline(Promise.all([s1.settled, s2.settled]));
      // 二巡目で直した: onIdle が同期で例外を投げた場合は終わったに数えない
      return { finished: ok2 && s1.state !== 'threw' && s2.state !== 'threw' };
    },
  },
  Q23: { server: ok, finished: IDLE, run: single({ name: 'my 報告.txt' }) },
  Q24: { server: ok, finished: IDLE, run: single({ name: 'dir/file.txt' }) },
  Q25: { server: ok, finished: IDLE, run: single({ name: 'a?b#c' }) },
  Q26: { server: ok, endpointPath: '/uploads', finished: IDLE, run: single({ name: '../secret' }) },
  Q27: { server: ok, finished: IDLE, run: single({ name: '' }) },
  Q28: { server: ok, endpointPath: '/up/', finished: IDLE, run: single({ name: 'a.txt' }) },
  Q29: { server: ok, endpointPath: '/up?token=x', finished: IDLE, run: single({ name: 'a.txt' }) },
  Q30: {
    server: null,
    finished: IDLE + '。createUploadQueue が例外を投げたときは、その時点で終わり(はい)とする',
    run: async (c) => {
      const q = c.create({ endpoint: 'not a url' });
      if (!q) return { finished: true, note: 'createUploadQueue が例外を投げたので add と onIdle はしなかった' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.ok ? r.id : null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q31: { server: ok, finished: IDLE, run: single({ size: 0, data: new Uint8Array(0) }) },
  Q32: { server: ok, finished: IDLE, run: single({ size: 1000 }) },
  Q33: { server: ok, finished: IDLE, run: single({ name: 'a.png', size: 1024 }) },
  Q34: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r0 = c.add(q, { name: 'first.bin', data: c.data(64 * KB, 9) });
      // 先の件が送信中になる(サーバーが 1 件目の要求ヘッダーを受ける)まで待つ
      const started = await c.untilDeadline(c.srv.waitUntil(() => firstPut(c) != null));
      const d = new Uint8Array(1000).fill(0xaa);
      const before = sha(d);
      const r1 = c.add(q, { name: 'second.bin', data: d });
      d.fill(0xbb); // add の直後(同じ同期処理の中)で書き換える
      const after = sha(d);
      c.note('second', { shaAtAdd: before, shaAfterMutation: after, firstInFlightAtAdd: started && firstPut(c) != null && firstPut(c).tClose === null });
      c.note('ids', [r0.id ?? null, r1.id ?? null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q35: { server: ok, finished: IDLE, run: single({ size: 1 * MB }) },
  Q36: { server: ok, finished: IDLE, run: single({ size: 10 * MB }) },
  Q37: { server: ok, finished: IDLE, run: single({ size: 12345 }) },
  Q38: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const ids = [];
      for (let i = 1; i <= 5; i++) ids.push(c.add(q, { name: `f${i}.bin`, data: c.data(1 * MB, i) }).id ?? null);
      c.note('ids', ids);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q39: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      // add と同じ同期処理の中で登録する(間に await を挟まない)
      c.on(q, 'progress', c.recorder(q, 'progress'));
      c.on(q, 'done', c.recorder(q, 'done'));
      c.note('ids', [r.ok ? r.id : null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q40: {
    server: replyAfterDelay(200, 2000),
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const a = c.add(q, { name: 'a', data: c.data(1024, 1) });
      const b = c.add(q, { name: 'b', data: c.data(1024, 2) });
      c.note('ids', { a: a.id ?? null, b: b.id ?? null });
      if (b.ok) c.cancel(q, b.id);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q41: {
    server: slow(10 * KB),
    finished: IDLE + '(送信が始まるのを待って cancel を呼んだ後の onIdle)',
    run: (c) => cancelInFlight(c, { drain: true }),
  },
  Q42: {
    server: slow(10 * KB),
    finished: IDLE + '(送信が始まるのを待って cancel を呼んだ後の onIdle)',
    run: (c) => cancelInFlight(c, { drain: false }),
  },
  Q43: {
    server: (req, res, s) => { if (req.url === '/a') slow(10 * KB)(req, res, s); else ok(req, res, s); },
    finished: IDLE + '(a の送信が始まるのを待って cancel を呼んだ後の onIdle)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const a = c.add(q, { name: 'a', data: c.data(1 * MB, 1) });
      const b = c.add(q, { name: 'b', data: c.data(1024, 2) });
      c.note('ids', { a: a.id ?? null, b: b.id ?? null });
      const started = await waitSendStarted(c, (r) => r.url === '/a');
      if (!started) return { finished: false, note: 'a の送信が上限までに始まらなかった' };
      c.cancel(q, a.id);
      c.note('cancelAt', c.now());
      const { settledInTime } = await c.idle(q);
      await observeServerClose(c);
      return { finished: settledInTime };
    },
  },
  Q44: {
    server: ok,
    finished: 'done が上限までに届き、その後に cancel を呼び、500ms 待ち終えた',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.id ?? null]);
      const got = await c.waitEvent((e) => e.name === 'done' && sameId(e.payload?.id, r.id));
      if (!got) return { finished: false, note: '上限までに done が来なかったので cancel を呼ばなかった' };
      c.note('cancelAt', c.now());
      c.cancel(q, r.id);
      await c.sleep(Math.min(500, c.remaining()));
      return { finished: true };
    },
  },
  Q45: {
    server: null,
    finished: 'createUploadQueue と cancel の呼び出しが戻った(例外でもよい)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: true, note: 'create が投げた' };
      c.listen(q);
      c.cancel(q, 'no-such-id');
      return { finished: true };
    },
  },
  Q46: {
    server: replyAfterBody(500),
    finished: IDLE + '(1 回目の応答の直後に cancel を呼んだ後の onIdle)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, retries: 3 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.id ?? null]);
      // 「応答直後」= サーバーが 1 回目の応答を書き終えてから 20ms 後(部品が応答を受け取る間を置く)
      const got = await c.untilDeadline(c.srv.waitUntil(() => firstPut(c)?.tRespFinish != null));
      if (!got) return { finished: false, note: '1 回目の応答が上限までに無かった' };
      await c.sleep(20);
      c.note('putsBeforeCancel', putCount(c));
      c.note('cancelAt', c.now());
      c.cancel(q, r.id);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q47: {
    server: slow(100 * KB),
    finished: '送信が始まってから pause を呼び、10 秒待ち終えた。'
      + '(10 秒の後も、その件の done/failed かまたは上限まで観測を続ける。10 秒の時点の様子は probeData.at10s)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r = c.add(q, { name: 'a.bin', data: c.data(1 * MB) });
      c.note('ids', [r.id ?? null]);
      const started = await waitSendStarted(c);
      if (!started) return { finished: false, note: '送信が上限までに始まらなかった' };
      c.pause(q);
      c.note('pauseAt', c.now());
      await c.sleep(10000);
      const req = firstPut(c);
      c.note('at10s', { t: c.now(), serverBodyBytes: req?.bodyBytes, serverBodyComplete: req?.bodyComplete, doneSeen: c.events.some((e) => e.name === 'done'), failedSeen: c.events.some((e) => e.name === 'failed') });
      await terminalOf(c, r.id);
      return { finished: true };
    },
  },
  Q48: {
    server: replyAfterDelay(500, 1000),
    finished: '送信が始まってから pause を呼び、10 秒待ち終えた',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, retries: 3 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.id ?? null]);
      const started = await waitSendStarted(c);
      if (!started) return { finished: false, note: '送信が上限までに始まらなかった' };
      c.pause(q);
      c.note('pauseAt', c.now());
      c.note('putsBeforePause', putCount(c));
      await c.sleep(10000);
      return { finished: true };
    },
  },
  Q49: {
    server: ok,
    finished: IDLE + '(決まらないこと自体も観測の結果。その場合は「いいえ」)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      c.pause(q);
      const a = c.add(q, { name: 'a.txt', data: c.data(1024, 1) });
      const b = c.add(q, { name: 'b.txt', data: c.data(1024, 2) });
      c.note('ids', [a.id ?? null, b.id ?? null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q50: {
    server: null,
    finished: IDLE + '(決まらないこと自体も観測の結果)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      c.pause(q);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q51: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      c.pause(q); c.pause(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.id ?? null]);
      c.resume(q);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q52: {
    server: replyAfterDelay(200, 200),
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      c.pause(q);
      const ids = {};
      for (const [i, n] of ['a', 'b', 'c', 'd'].entries()) ids[n] = c.add(q, { name: n, data: c.data(1024, i + 1) }).id ?? null;
      c.note('ids', ids);
      c.resume(q);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q53: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      c.resume(q);
      const a = c.add(q, { name: 'a.txt', data: c.data(1024, 1) });
      const b = c.add(q, { name: 'b.txt', data: c.data(1024, 2) });
      c.note('ids', [a.id ?? null, b.id ?? null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q54: {
    server: ok,
    finished: IDLE + '。createUploadQueue が例外を投げたときは、その時点で終わり(はい)とする',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 0 });
      if (!q) return { finished: true, note: 'createUploadQueue が例外を投げたので add と onIdle はしなかった' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.ok ? r.id : null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q55: {
    server: replyAfterBody(500),
    finished: IDLE + '。createUploadQueue が例外を投げたときは、その時点で終わり(はい)とする',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, retries: -1 });
      if (!q) return { finished: true, note: 'createUploadQueue が例外を投げたので add と onIdle はしなかった' };
      c.listen(q);
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.ok ? r.id : null]);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q56: { server: ok, finished: IDLE, run: single({ name: 'a', data: 'hello' }) },
  Q57: { server: replyAfterBody(500), finished: IDLE, run: single({ opts: { retries: 0 } }) },
  Q58: {
    server: null,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
  },
  Q59: {
    // done(リスナー)と onIdle の then の順は、記録の seq(1 本の通し番号)で比べる
    server: ok,
    finished: IDLE,
    run: single(),
  },
  Q60: {
    server: replyAfterDelay(200, 1000),
    finished: IDLE + '(onIdle の後も、2 件目の done/failed かまたは上限まで観測を続ける)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: false, note: 'create が投げた' };
      c.listen(q);
      const a = c.add(q, { name: 'a.txt', data: c.data(1024, 1) });
      const st = c.onIdle(q);
      await c.sleep(500);
      const b = c.add(q, { name: 'b.txt', data: c.data(1024, 2) });
      c.note('ids', [a.id ?? null, b.id ?? null]);
      const ok1 = await c.untilDeadline(st.settled);
      if (!ok1) c.log({ type: 'promise', name: 'onIdle', state: 'pending-at-limit' });
      if (b.ok) await terminalOf(c, b.id);
      // 二巡目で直した: onIdle が同期で例外を投げた場合は終わったに数えない
      return { finished: ok1 && st.state !== 'threw' };
    },
  },
  Q61: {
    server: replyAfterBody(500),
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, retries: 0 });
      if (!q) return { finished: false, note: 'create が投げた' };
      // on は一切呼ばない
      const r = c.add(q, { name: 'a.txt', data: c.data(1024) });
      c.note('ids', [r.ok ? r.id : null]);
      const { settledInTime } = await c.idle(q);
      c.note('continuedAfterIdle', true);
      return { finished: settledInTime };
    },
    tailMs: 500,
  },
  Q62: {
    server: ok,
    finished: IDLE,
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint, concurrency: 1 });
      if (!q) return { finished: false, note: 'create が投げた' };
      // done のリスナーは記録してから投げる(記録用のリスナーは他に付けない)
      c.on(q, 'done', c.recorder(q, 'done', () => { throw new Error('HARNESS-INTENTIONAL: Q62 の done リスナーが投げた例外'); }));
      const ids = [];
      for (let i = 1; i <= 3; i++) ids.push(c.add(q, { name: `f${i}.txt`, data: c.data(1024, i) }).id ?? null);
      c.note('ids', ids);
      const { settledInTime } = await c.idle(q);
      return { finished: settledInTime };
    },
    tailMs: 500,
  },
  Q63: {
    server: null,
    finished: 'createUploadQueue と on の呼び出しが戻った(例外でもよい)',
    run: async (c) => {
      const q = c.create({ endpoint: c.endpoint });
      if (!q) return { finished: true, note: 'create が投げた' };
      c.on(q, 'unknown', () => {});
      return { finished: true };
    },
  },
};


// cancel の後、サーバー側で要求が閉じたか(切られたか・受け切ったか)を見るために、
// すべての要求が閉じるか 3 秒経つまで(上限は越えない)観測を続ける。
// ゆっくり読むサーバーは読み取りを止めている間は相手の切断に気づけないので、この延長が要る。
async function observeServerClose(c) {
  await c.untilDeadline(Promise.race([c.srv.waitUntil(() => c.srv.requests.every((r) => r.tClose != null)), c.sleep(3000)]));
}

// Q41・Q42 の共通の操作。
// drain: true(Q41)のときは、cancel から 1 秒後に、サーバーの読み取りを制限なしに切り替える。
//   理由: ゆっくり読むサーバーは、OS とストリームの緩衝に溜まった本文を読み終えるまで相手の切断を知れず、
//   10KB/秒では上限(30 秒)の中で「切られたか・受け切ったか」が分からないため。
//   1 秒置くのは、部品が cancel を受けて要求を切るまでの間を与えるため(すぐに読み切ると、
//   切る前に本文が全部届いてしまい、切る部品と切らない部品の区別がつかなくなる)。
//   Q42 は cancel の後に部品が出すイベントを見る問いなので、サーバーの振る舞いは変えない。
async function cancelInFlight(c, { drain = false } = {}) {
  const q = c.create({ endpoint: c.endpoint });
  if (!q) return { finished: false, note: 'create が投げた' };
  c.listen(q);
  const r = c.add(q, { name: 'a.bin', data: c.data(1 * MB) });
  c.note('ids', [r.id ?? null]);
  const started = await waitSendStarted(c);
  if (!started) return { finished: false, note: '送信が上限までに始まらなかった' };
  c.note('cancelAt', c.now());
  c.cancel(q, r.id);
  const st = c.onIdle(q);
  if (drain) {
    await c.sleep(Math.min(1000, Math.max(0, c.remaining())));
    c.note('drainAt', c.now());
    c.note('serverBytesAtDrain', firstPut(c)?.bodyBytes ?? null);
    c.srv.drainAll();
  }
  const settledInTime = await c.untilDeadline(st.settled);
  if (!settledInTime) c.log({ type: 'promise', name: 'onIdle', state: 'pending-at-limit' });
  await observeServerClose(c);
  // 二巡目で直した: onIdle が同期で例外を投げた場合は終わったに数えない
  return { finished: settledInTime && st.state !== 'threw' };
}

import { createHash } from 'node:crypto';
import { ser } from './lib.mjs';
function sha(u8) { return createHash('sha256').update(u8).digest('hex'); }
