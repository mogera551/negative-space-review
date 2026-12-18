// 60 問の作り方。問いの本文は probes.tsv にあり、ここでは変えない。
// 各問いは次を持つ:
//   limitMs   : 問いの「待つ時間の上限」(ミリ秒)。子の強制の打ち切りは limitMs + 5000。
//   server    : 偽サーバーが要求 1 件ごとに行うこと (c) => Promise。null なら偽サーバーを立てない。
//   freePort  : true なら、誰も待ち受けていないポートの URL を使う(P42)。
//   urlPath   : 部品に渡す URL の道(既定 '/stream')
//   client    : 子プロセスで行う操作 (h) => Promise。依頼文の公開 API(createEventStream, on, close, readyState, signal)だけを使う。
//   done      : 「終わった」の定め。{ def: 文, fn: (v) => ({ done, at }) }。at は t0 からのミリ秒。
//               上限までに終わった = done かつ at <= limitMs。
//               リスナーの呼び出しと readyState は観測の窓の中(phase 'op')のものだけを数える
//               (確かめの側の後片付けの close() が起こしたものを数えないため)。
//   facts     : 要約(summarize.mjs)に出す事実の種類
//   endAfterOp: true なら、操作を終えたところで観測の窓を閉じる(既定は上限まで見続ける)
//   pollMs    : readyState を読む間隔(既定 10ms。0 なら読まない)
//   processMode: 'monitor' なら uncaughtException の聞き手を置かず、uncaughtExceptionMonitor だけで見る
//
// 偽サーバーの言葉の決め方(README にも書く):
//   「接続を保つ」   : 200 text/event-stream のヘッダーと台本を送り、応答を終えずに置いておく。
//   「送って切る」   : 台本を書き、書き終わりを待ってから 20ms 後にソケットを壊す(チャンクの終わりを送らない)。
//   「本文を(正常に)終える」: res.end() でチャンク形式の本文を正しく終える。
//   「即座に切る」/「何も送らずに即座に切る」: 要求を受けたらすぐ、何も送らずにソケットを壊す。
//   台本に書いていない回の要求: 200 text/event-stream のヘッダーだけ送って保つ(hold)。
//   P18 の「何も返さず保つ」: ヘッダーも送らずに置いておく(silent)。

// ---------- 偽サーバーの台本の部品 ----------
const write = async (c, chunks) => {
  for (const ch of chunks) {
    if (typeof ch === 'number') await c.sleep(ch);
    else await c.write(ch);
  }
};
const S = {
  // 接続を保つ
  keep: (...chunks) => async (c) => {
    c.head();
    await write(c, chunks);
    c.scriptDone();
  },
  // 送って切る
  sendCut: (...chunks) => async (c) => {
    c.head();
    await write(c, chunks);
    await c.cut();
    c.scriptDone();
  },
  // 送って本文を正常に終える
  sendEnd: (...chunks) => async (c) => {
    c.head();
    await write(c, chunks);
    c.end();
    c.scriptDone();
  },
  hold: async (c) => {
    c.head();
  },
  silent: async () => {},
  drop: async (c) => {
    c.drop();
    c.scriptDone();
  },
  status: (code) => async (c) => {
    c.status(code);
    c.scriptDone();
  },
  // n 回目の要求ごとに台本を変える。書いていない回は dflt。
  byN: (map, dflt) => async (c) => (map[c.n] || dflt || S.hold)(c),
};

// ---------- 子の側の操作の部品 ----------
const listen = (names, opts) => async (h) => {
  const s = h.create(h.url, opts);
  for (const n of names) h.on(s, n);
};

// ---------- 「終わった」の部品 ----------
const yes = (at) => ({ done: true, at });
const no = { done: false, at: null };
const D = {
  parse: {
    def: '偽サーバーが 1 回目の要求に台本をすべて書き終え、かつ登録したリスナーのどれかが 1 回以上呼ばれた',
    fn: (v) => {
      const r = v.reqs[0];
      const e = v.events.find((x) => x.phase === 'op');
      if (!r || r.scriptDoneAt == null || !e) return no;
      return yes(Math.max(r.scriptDoneAt, e.t));
    },
  },
  req: (k, path) => ({
    def: `${path ? path + ' への ' : ''}${k} 回目の要求が偽サーバーに届いた`,
    fn: (v) => {
      const rs = path ? v.reqs.filter((r) => r.path === path) : v.reqs;
      return rs[k - 1] ? yes(rs[k - 1].t) : no;
    },
  }),
  reqScript: {
    def: '1 回目の要求が偽サーバーに届き、偽サーバーが台本を書き終えた',
    fn: (v) => (v.reqs[0] && v.reqs[0].scriptDoneAt != null ? yes(v.reqs[0].scriptDoneAt) : no),
  },
  event: (name, count = 1) => ({
    def: `${name} のリスナーが${count > 1 ? ' ' + count + ' 回' : ''}呼ばれた`,
    fn: (v) => {
      const es = v.events.filter((e) => e.name === name && e.phase === 'op');
      return es[count - 1] ? yes(es[count - 1].t) : no;
    },
  }),
  anyEvent: {
    def: '登録したリスナーのどれかが呼ばれた',
    fn: (v) => {
      const e = v.events.find((x) => x.phase === 'op');
      return e ? yes(e.t) : no;
    },
  },
  opCall: (prefix, count = 1) => ({
    def: `操作の ${prefix} を${count > 1 ? ' ' + count + ' 回' : ''}呼び終えた`,
    fn: (v) => {
      const cs = v.calls.filter((c) => c.what.startsWith(prefix) && c.why !== 'teardown' && c.phase === 'op');
      return cs[count - 1] ? yes(cs[count - 1].t) : no;
    },
  }),
  createThrew: {
    def: 'createEventStream が同期で例外を投げた',
    fn: (v) => {
      const c = v.calls.find((x) => x.what.startsWith('createEventStream') && x.threw);
      return c ? yes(c.t) : no;
    },
  },
  createCalled: {
    def: 'createEventStream の呼び出しが戻った(値を返したか、例外を投げた)',
    fn: (v) => {
      const c = v.calls.find((x) => x.what.startsWith('createEventStream'));
      return c ? yes(c.t) : no;
    },
  },
  readyClosed: {
    def: "readyState が 'closed' になった",
    fn: (v) => {
      const s = v.states.find((x) => x.phase === 'op' && x.value && x.value.v === 'closed');
      return s ? yes(s.t) : no;
    },
  },
  windowEnd: {
    def: '観測の窓の終わり(上限)まで子プロセスが動き続けた',
    fn: (v) => (v.windowEndAt != null ? yes(Math.min(v.windowEndAt, v.limit)) : no),
  },
  childSelfExit: {
    def: '子プロセスが強制の打ち切りなしに自分で終わった(終わった時刻)',
    fn: (v) => (v.child && !v.child.killed && v.child.exitAt != null ? yes(v.child.exitAt) : no),
  },
  socketClosedByClient: {
    def: '偽サーバーで、部品の側から 1 回目の要求のソケットが閉じられた',
    fn: (v) => {
      const r = v.reqs[0];
      return r && r.closedBy === 'client' ? yes(r.closedAt) : no;
    },
  },
  respWritten: {
    def: '偽サーバーが 1 秒後の応答を書いた',
    fn: (v) => (v.reqs[0] && v.reqs[0].scriptDoneAt != null ? yes(v.reqs[0].scriptDoneAt) : no),
  },
};
const any = (...ds) => ({
  def: ds.map((d) => d.def).join('、または '),
  fn: (v) => {
    const ats = ds.map((d) => d.fn(v)).filter((r) => r.done).map((r) => r.at);
    return ats.length ? yes(Math.min(...ats)) : no;
  },
});
const all = (...ds) => ({
  def: ds.map((d) => (d.def.includes('、または') ? `(${d.def})` : d.def)).join('、かつ '),
  fn: (v) => {
    const rs = ds.map((d) => d.fn(v));
    return rs.every((r) => r.done) ? yes(Math.max(...rs.map((r) => r.at))) : no;
  },
});

// 要約に出す事実の既定の組
const PARSE_FACTS = ['events', 'codepoints', 'reqs'];
const RECONN_FACTS = ['reqs', 'lei', 'events'];

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const A_BYTES = Buffer.from('あ', 'utf8'); // E3 81 82

// ---------- 60 問 ----------
export const PROBES = {
  P01: { limitMs: 2000, server: S.keep('event: foo\ndata: x\n\n'), client: listen(['message', 'foo']), done: D.parse, facts: PARSE_FACTS },
  P02: { limitMs: 2000, server: S.keep('data: x\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P03: { limitMs: 2000, server: S.keep('event:\ndata: x\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P04: { limitMs: 2000, server: S.keep('data: a\ndata: b\ndata: c\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P05: { limitMs: 2000, server: S.keep('data: a\ndata:\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P06: { limitMs: 2000, server: S.keep('data:  x\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  // 「続けて」: 2 つのブロックを別々の write で送る
  P07: { limitMs: 2000, server: S.keep('event: foo\nid: 1\n\n', 'data: y\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P08: { limitMs: 2000, server: S.keep('data:\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P09: {
    limitMs: 2000,
    server: S.keep(': ping\n\n', ': ping\n\n', ': ping\n\n', 'data: x\n\n'),
    client: listen(['open', 'message', 'error']),
    done: D.parse,
    facts: PARSE_FACTS,
  },
  P10: { limitMs: 2000, server: S.keep('data\n\n'), client: listen(['message', 'error']), done: D.parse, facts: PARSE_FACTS },
  P11: { limitMs: 2000, server: S.keep('foo: bar\ndata: x\n\n'), client: listen(['message', 'error']), done: D.parse, facts: PARSE_FACTS },
  P12: { limitMs: 2000, server: S.keep('event: a\r\ndata: x\r\n\r\ndata: y\r\n\r\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P13: { limitMs: 2000, server: S.keep('data: x\rdata: y\r\rdata: z\r\r'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P14: { limitMs: 2000, server: S.keep('data: a\r', 100, '\ndata: b\r\n\r\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P15: { limitMs: 2000, server: S.keep(Buffer.concat([BOM, Buffer.from('data: x\n\n')])), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  // 「あ」(E3 81 82)を 1 バイト目と 2 バイト目の間で分ける: 「data: 」+E3 | 81 82 +「\n\n」
  P16: {
    limitMs: 2000,
    server: S.keep(Buffer.concat([Buffer.from('data: '), A_BYTES.subarray(0, 1)]), 100, Buffer.concat([A_BYTES.subarray(1), Buffer.from('\n\n')])),
    client: listen(['message']),
    done: D.parse,
    facts: PARSE_FACTS,
  },
  P17: {
    limitMs: 2000,
    server: S.keep('data: ', Buffer.from([0xff, 0xfe]), '\n\n', 'data: ok\n\n'),
    client: listen(['message', 'error']),
    done: D.parse,
    facts: ['events', 'codepoints', 'reqs', 'sockets'],
  },
  P18: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendEnd('data: a\n\ndata: b\n') }, S.silent),
    client: listen(['message', 'error', 'close'], { retryMs: 500 }),
    done: any(D.req(2), D.event('close')),
    facts: ['events', 'reqs', 'ready'],
  },
  P19: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('data: a\n'), 2: S.keep('data: b\n\n') }),
    client: listen(['message'], { retryMs: 200 }),
    done: D.req(2),
    facts: RECONN_FACTS,
  },
  P20: { limitMs: 2000, server: S.keep('data: 1\n\ndata: 2\n\ndata: 3\n\n'), client: listen(['message']), done: D.parse, facts: PARSE_FACTS },
  P21: { limitMs: 2000, server: S.keep('id: 5\ndata: a\n\ndata: b\n\n'), client: listen(['message']), done: D.parse, facts: ['events', 'reqs'] },
  P22: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('id: 5\ndata: a\n\nid:\ndata: b\n\n') }),
    client: listen(['message'], { retryMs: 200 }),
    done: D.req(2),
    facts: RECONN_FACTS,
  },
  P23: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('id: 1\ndata: a\n\nid: x\0y\ndata: b\n\n') }),
    client: listen(['message', 'error'], { retryMs: 200 }),
    done: D.req(2),
    facts: RECONN_FACTS,
  },
  P24: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('id: 1\ndata: a\n\nid: 2\n\n') }),
    client: listen([], { retryMs: 200 }),
    done: D.req(2),
    facts: ['reqs', 'lei'],
  },
  P25: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('data: a\n\n') }),
    client: listen([], { retryMs: 200 }),
    done: D.req(2),
    facts: ['reqs', 'lei'],
  },
  P26: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('id: あ\ndata: a\n\n') }),
    client: listen(['message', 'error'], { retryMs: 200 }),
    done: D.req(2),
    facts: ['reqs', 'lei', 'events'],
  },
  // P27, P29: 観測が「error イベントの有無」を求めるので on('error') を登録する(coverage.tsv に記す)
  P27: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('retry: abc\ndata: a\n\n') }, S.drop),
    client: listen(['error'], { retryMs: 300 }),
    done: D.req(2),
    facts: ['reqs', 'intervals', 'evcount'],
  },
  P28: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('retry: 0\n\n') }, S.drop),
    client: async (h) => {
      const s = h.create(h.url, { retryMs: 1000 });
      await h.sleep(2000 - h.now());
      h.close(s);
    },
    done: D.opCall('close()'),
    facts: ['reqs', 'intervals', 'reqsBefore2000', 'calls'],
  },
  P29: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('retry: -100\n\n') }, S.drop),
    client: listen(['error'], { retryMs: 300 }),
    done: D.req(2),
    facts: ['reqs', 'intervals', 'evcount'],
  },
  P30: {
    limitMs: 4000,
    server: S.byN({ 1: S.sendCut('retry: 100\n\n') }, S.drop),
    client: listen([], { retryMs: 1500 }),
    done: D.req(2),
    facts: ['reqs', 'intervals'],
  },
  P31: {
    limitMs: 6000,
    server: S.byN({ 1: S.sendCut('retry: 200\n\n') }, S.drop),
    client: listen([], { retryMs: 1500 }),
    done: D.req(4),
    facts: ['reqs', 'intervals'],
  },
  P32: { limitMs: 15000, server: S.sendEnd(), client: listen([]), done: D.req(3), facts: ['reqs', 'intervals'] },
  P33: { limitMs: 6000, server: S.status(503), client: listen([], { retryMs: 100 }), done: D.req(4), facts: ['reqs', 'intervals'] },
  // 観測が「close イベントの有無」を求めるので on('close') を登録する
  P34: {
    limitMs: 5000,
    server: S.sendEnd(),
    client: listen(['close'], { retryMs: 50 }),
    done: any(D.event('close'), D.windowEnd),
    facts: ['reqs', 'ready', 'events'],
  },
  P35: {
    limitMs: 3000,
    server: S.status(500),
    client: listen(['open', 'error', 'close'], { retryMs: 200 }),
    done: any(D.req(2), D.event('close'), D.readyClosed),
    facts: ['reqs', 'events', 'ready'],
  },
  P36: {
    limitMs: 3000,
    server: S.status(204),
    client: listen(['open', 'error', 'close'], { retryMs: 200 }),
    done: any(D.req(2), D.event('close'), D.readyClosed),
    facts: ['reqs', 'events', 'ready'],
  },
  P37: {
    limitMs: 2000,
    server: null,
    client: async (h) => {
      const s = h.create('not a url');
      if (s !== undefined) {
        h.on(s, 'error');
        h.on(s, 'close');
      }
    },
    done: any(D.createThrew, D.anyEvent, D.readyClosed),
    facts: ['calls', 'events', 'ready'],
  },
  P38: {
    limitMs: 3000,
    server: async (c) => {
      c.head(200, { 'Content-Type': 'text/plain' });
      await c.write('data: x\n\n');
      c.scriptDone();
    },
    client: listen(['open', 'message', 'error', 'close'], { retryMs: 200 }),
    done: any(D.req(2), D.event('close'), D.readyClosed, D.event('message')),
    facts: ['reqs', 'events', 'ready'],
  },
  P39: {
    limitMs: 2000,
    server: async (c) => {
      c.head(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      await c.write('data: x\n\n');
      c.scriptDone();
    },
    client: listen(['open', 'message', 'error']),
    done: D.parse,
    facts: ['events', 'ready', 'reqs'],
  },
  P40: {
    limitMs: 2000,
    server: S.keep('data: x\n\n'),
    client: async (h) => {
      const s = h.create(h.url);
      h.on(s, 'message', { label: 'A' });
      h.on(s, 'message', { label: 'B' });
      h.on(s, 'message', { label: 'C' });
    },
    done: D.parse,
    facts: ['events'],
  },
  P41: {
    limitMs: 3000,
    urlPath: '',
    server: async (c) => {
      if (c.path === '/a') return c.redirect(307, '/b');
      if (c.path === '/b') return S.byN({ 1: S.sendCut('id: 7\ndata: x\n\n') })({ ...c, n: c.nPath });
      return S.hold(c);
    },
    client: async (h) => {
      const s = h.create(h.url + '/a', { retryMs: 200 });
      h.on(s, 'message');
      h.on(s, 'error');
    },
    done: D.req(2, '/b'),
    facts: ['reqsPath', 'lei', 'events'],
  },
  P42: {
    limitMs: 3000,
    server: null,
    freePort: true,
    client: listen(['error', 'close'], { retryMs: 200 }),
    done: any(D.event('error', 2), D.event('close')),
    facts: ['events', 'ready'],
  },
  P43: {
    limitMs: 10000,
    server: S.silent,
    client: listen(['open', 'error', 'close'], { retryMs: 200 }),
    done: any(D.anyEvent, D.req(2)),
    facts: ['events', 'reqs', 'ready', 'sockets'],
  },
  P44: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendEnd('data: x\n\n') }),
    client: listen(['open', 'message', 'error', 'close'], { retryMs: 300 }),
    done: D.req(2),
    facts: ['events', 'ready', 'reqs'],
  },
  P45: {
    limitMs: 2000,
    server: S.sendCut('data: x\n\n'),
    client: async (h) => {
      const s = h.create(h.url, { retryMs: 200 });
      h.on(s, 'open');
      await h.sleep(1100 - h.now());
      h.close(s);
    },
    done: D.opCall('close()'),
    facts: ['reqs', 'evcount', 'calls'],
  },
  P46: {
    limitMs: 3000,
    pollMs: 50,
    server: S.byN({ 1: S.sendCut('data: x\n\n') }),
    client: listen([], { retryMs: 1000 }),
    done: D.req(2),
    facts: ['ready', 'reqs', 'sockets'],
  },
  P47: { limitMs: 2000, server: S.keep('data: x\n\n'), client: listen(['open', 'message']), done: D.parse, facts: ['events', 'reqs'] },
  P48: { limitMs: 2000, server: S.keep('data: x\n\n'), client: listen([]), done: D.reqScript, facts: ['hdrs1'] },
  P49: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('id: 9\ndata: a\n\n') }),
    client: listen([], { headers: { 'Last-Event-ID': '3' }, retryMs: 200 }),
    done: D.req(2),
    facts: ['reqs', 'lei'],
  },
  P50: {
    limitMs: 2000,
    server: S.keep('data: x\n\n'),
    client: listen([], { headers: { accept: 'application/json' } }),
    done: D.reqScript,
    facts: ['accept', 'reqs'],
  },
  P51: {
    limitMs: 2000,
    server: S.keep('data: x\n\n'),
    client: async (h) => {
      const s = h.create(h.url, { headers: new Headers({ 'X-Test': '1' }) });
      h.on(s, 'error');
    },
    done: any(D.reqScript, D.createThrew, D.event('error')),
    facts: ['xtest', 'calls', 'events'],
  },
  P52: {
    limitMs: 2000,
    server: S.keep('data: x\n\n'),
    client: async (h) => {
      const s = h.create(h.url);
      h.on(s, 'close');
      h.on(s, 'error');
      await h.waitOpen();
      h.close(s);
      h.close(s);
    },
    done: D.opCall('close()', 2),
    facts: ['events', 'calls', 'ready'],
  },
  // 要求が届いたら 1 秒置いて、ヘッダーと「data: x\n\n」を返す(ソケットが閉じていれば書かない)
  P53: {
    limitMs: 3000,
    server: async (c) => {
      await c.sleep(1000);
      if (c.isClosed()) return c.note('ソケットが閉じていたので 1 秒後の応答は書かなかった');
      c.head();
      await c.write('data: x\n\n');
      c.scriptDone();
    },
    client: async (h) => {
      const s = h.create(h.url);
      for (const n of ['open', 'message', 'error', 'close']) h.on(s, n);
      await h.waitServer('request');
      h.close(s);
    },
    done: all(D.opCall('close()'), any(D.socketClosedByClient, D.respWritten)),
    facts: ['sockets', 'events', 'ready', 'calls', 'reqs'],
  },
  // 観測が「close イベントの有無と順」を求めるので on('close') も登録する
  P54: {
    limitMs: 2000,
    server: S.keep('data: 1\n\ndata: 2\n\ndata: 3\n\n'),
    client: async (h) => {
      const s = h.create(h.url);
      h.on(s, 'message', {
        onCall: (_args, n) => {
          if (n === 1) h.close(s);
        },
      });
      h.on(s, 'close');
    },
    done: D.opCall('close()'),
    facts: ['events', 'calls'],
  },
  P55: {
    limitMs: 3000,
    server: S.byN({ 1: S.sendCut('data: x\n\n') }),
    client: async (h) => {
      const s = h.create(h.url, { retryMs: 1000 });
      h.on(s, 'close');
      h.on(s, 'error');
      await h.waitServer('cut');
      await h.sleep(200);
      h.close(s);
    },
    done: D.opCall('close()'),
    facts: ['reqs', 'events', 'ready', 'calls'],
  },
  P56: {
    limitMs: 2000,
    server: S.hold,
    client: async (h) => {
      const ac = new AbortController();
      h.abort(ac);
      const s = h.create(h.url, { signal: ac.signal });
      if (s !== undefined) for (const n of ['open', 'error', 'close']) h.on(s, n);
    },
    done: D.createCalled,
    facts: ['reqs', 'calls', 'events', 'ready'],
  },
  P57: {
    limitMs: 2000,
    server: S.keep('data: x\n\n'),
    client: async (h) => {
      const ac = new AbortController();
      const s = h.create(h.url, { signal: ac.signal });
      h.on(s, 'error');
      h.on(s, 'close');
      await h.waitOpen();
      h.abort(ac);
    },
    done: all(D.opCall('controller.abort()'), any(D.socketClosedByClient, D.event('close'), D.event('error'))),
    facts: ['events', 'ready', 'sockets', 'calls'],
  },
  P58: {
    limitMs: 5000,
    endAfterOp: true,
    server: S.byN({ 1: S.sendCut('retry: 60000\ndata: x\n\n') }),
    client: async (h) => {
      const s = h.create(h.url);
      let got;
      const first = new Promise((r) => (got = r));
      h.on(s, 'message', { onCall: () => got() });
      await first;
      await h.sleep(300);
      h.close(s);
    },
    done: D.childSelfExit,
    facts: ['exit', 'calls', 'events', 'reqs'],
  },
  P59: {
    limitMs: 2000,
    server: S.keep('data: 1\n\ndata: 2\n\n'),
    client: async (h) => {
      const s = h.create(h.url);
      h.on(s, 'message', {
        label: 'throwing',
        onCall: () => {
          throw new Error('probe-listener-throw');
        },
      });
      h.on(s, 'message', { label: 'recording' });
      h.on(s, 'error');
    },
    done: D.parse,
    facts: ['events', 'uncaughtDetail', 'ready', 'reqs'],
  },
  P60: {
    limitMs: 3000,
    endAfterOp: true,
    processMode: 'monitor',
    server: S.status(500),
    client: async (h) => {
      const s = h.create(h.url, { retryMs: 200 });
      await h.sleep(1000);
      h.close(s);
    },
    done: {
      def: '子プロセスが強制の打ち切りなしに終わった(自分で正常に終わったか、落ちたか)',
      fn: (v) => (v.child && !v.child.killed && v.child.exitAt != null ? yes(v.child.exitAt) : no),
    },
    facts: ['exit', 'stderr', 'reqs', 'uncaughtDetail', 'calls'],
  },
};

for (const [id, p] of Object.entries(PROBES)) p.id = id;
