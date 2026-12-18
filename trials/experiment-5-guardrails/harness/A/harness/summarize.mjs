// 入口: node harness/summarize.mjs <出力のフォルダ> <部品の記号> > observations.tsv
// 列: 問い	部品	回	上限までに終わったか	未処理の例外・reject	残った物	観測の要約
// 観測の要約は、問いに答えるのに要る事実だけを 400 字以内で書く(解釈や良し悪しは書かない)。
// どの事実を出すかは probes.mjs の facts で問いごとに決める。

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PROBES } from './probes.mjs';

const [, , outArg, label] = process.argv;
if (!outArg || !label) {
  console.error('使い方: node harness/summarize.mjs <出力のフォルダ> <部品の記号> > observations.tsv');
  process.exit(2);
}
const dir = resolve(outArg);
const files = readdirSync(dir)
  .filter((f) => /^P\d+-\d+\.json$/.test(f))
  .sort((a, b) => {
    const [pa, ra] = a.match(/\d+/g).map(Number);
    const [pb, rb] = b.match(/\d+/g).map(Number);
    return pa - pb || ra - rb;
  });

const LIMIT = 400;
const clen = (s) => [...s].length;
const cell = (s) => String(s).replace(/[\t\r\n]+/g, ' ');

// ---- 値の書き方 ----
// 文字列は JSON の形で、見えにくい文字(制御文字、BOM、U+FFFD、ゼロ幅、孤立サロゲート)を \uXXXX にする
export function jstr(s) {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0) || cp === 0xfeff || cp === 0xfffd || (cp >= 0x200b && cp <= 0x200f) || cp === 0x2028 || cp === 0x2029 || (cp >= 0xd800 && cp <= 0xdfff))
      out += '\\u' + cp.toString(16).toUpperCase().padStart(4, '0');
    else out += ch;
  }
  return out + '"';
}

function fmt(d, depth = 0) {
  if (!d || typeof d !== 'object') return String(d);
  switch (d.t) {
    case 'string':
      return jstr(d.v) + (d.truncatedFrom ? `(${d.truncatedFrom}字)` : '');
    case 'undefined':
      return 'undefined';
    case 'null':
      return 'null';
    case 'number':
    case 'boolean':
    case 'bigint':
    case 'symbol':
      return String(d.v);
    case 'function':
      return `[関数 ${d.name || ''}]`;
    case 'error': {
      // 二巡目で直した: はじめは code・status・statusCode・cause だけを出していたが、部品が状態コードなどを
      // 別の名前のプロパティ(例: httpStatus)に入れると要約から落ちるので、stack・message・name 以外の自分のプロパティをすべて出す。
      const p = d.props || {};
      const extra = Object.keys(p)
        .filter((k) => !['stack', 'message', 'name', 'cause'].includes(k) && p[k] && p[k].t !== 'undefined')
        .map((k) => `${k}=${fmt(p[k], depth + 1)}`);
      if (p.cause && p.cause.t !== 'undefined' && depth < 2) extra.push(`cause=${fmt(p.cause, depth + 1)}`);
      return `${d.ctor}(${d.name}: ${jstr(String(d.message ?? ''))}${extra.length ? ', ' + extra.join(', ') : ''})`;
    }
    case 'harness':
      return `[確かめの側: ${d.message}]`;
    case 'getter-threw':
      return `[getter が例外 ${fmt(d.err, depth + 1)}]`;
    case 'no-stream':
      return '[戻り値なし]';
    case 'unreadable':
      return `[読めず ${d.err || ''}]`;
    case 'array':
      return `[${d.items.map((x) => fmt(x, depth + 1)).join(',')}]`;
    case 'headers':
      return `Headers${JSON.stringify(d.entries)}`;
    case 'object': {
      const own = Object.entries(d.props || {}).map(([k, v]) => `${k}:${fmt(v, depth + 1)}`);
      const inh = Object.entries(d.inherited || {}).map(([k, v]) => `${k}(継承):${fmt(v, depth + 1)}`);
      const name = d.ctor && d.ctor !== 'Object' ? d.ctor : '';
      if (depth > 1) return `${name}{…}`;
      return `${name}{${[...own, ...inh].join(',')}}`;
    }
    default:
      return `[${d.t}]`;
  }
}

const ms = (t) => (t == null ? '-' : String(Math.round(t)));
const listCap = (items, max) => (items.length > max ? [...items.slice(0, max), `…他${items.length - max}件`] : items);

function headerValues(req, name) {
  return req.rawHeaders.filter((h) => h.name.toLowerCase() === name.toLowerCase());
}
function showHeader(h) {
  return h.bytesHex ? `${jstr(h.value)}[bytes ${h.bytesHex}]` : jstr(h.value);
}
function readyOf(v) {
  return v && v.t === 'string' ? v.v : fmt(v);
}

// ---- 事実の種類 ----
const FACTS = {
  events(r, max) {
    const op = r.events.filter((e) => e.phase === 'op');
    const rest = r.events.filter((e) => e.phase !== 'op');
    const items = op.map((e) => `t${ms(e.t)} ${e.label}${e.args.length ? ' ' + e.args.map((a) => fmt(a)).join(' ') : ''}`);
    // 二巡目で足した: 登録したリスナーごとの回数を、0 回も含めて先に出す(「どのリスナーが何回呼ばれたか」を、呼ばれなかったものも含めて読めるように)
    const regs = registeredLabels(r);
    const cnt = regs.length ? `登録したリスナーの回数: ${regs.map((l) => `${l}×${op.filter((e) => e.label === l).length}`).join(', ')} / ` : '';
    let s = cnt + `イベント${op.length}件: ` + (items.length ? listCap(items, max).join('; ') : 'なし');
    if (rest.length) s += ` (後片付け中: ${countBy(rest.map((e) => e.label))})`;
    return s;
  },
  evcount(r) {
    const op = r.events.filter((e) => e.phase === 'op');
    const rest = r.events.filter((e) => e.phase !== 'op');
    // 二巡目で直した: 登録したのに呼ばれなかったリスナーも ×0 で出す
    const regs = registeredLabels(r);
    const labels = [...new Set([...regs, ...op.map((e) => e.label)])];
    return `イベント回数: ${labels.length ? labels.map((l) => `${l}×${op.filter((e) => e.label === l).length}`).join(', ') : 'リスナーなし'}` + (rest.length ? ` (後片付け中: ${countBy(rest.map((e) => e.label))})` : '');
  },
  codepoints(r, max) {
    const op = r.events.filter((e) => e.phase === 'op');
    const out = [];
    op.forEach((e, i) => {
      for (const a of e.args) {
        const d = a && a.t === 'object' && ((a.props && a.props.data) || (a.inherited && a.inherited.data));
        if (d && d.t === 'string' && /[^\x20-\x7e]/.test(d.v)) {
          out.push(`#${i + 1} data 符号位置 ${[...d.v].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ')}`);
        }
      }
    });
    return out.length ? listCap(out, max).join('; ') : '';
  },
  reqs(r, max) {
    if (!r.server) return '偽サーバーなし';
    const rq = r.server.requests;
    // 二巡目で足した: 要求ごとに、応答が誰によってどう閉じたか(閉:サ切 = 偽サーバーが切った、サ終 = 偽サーバーが本文を終えた、
    // 部品 = 部品の側が閉じた、後片付け = 確かめの側の後片付けで閉じた)
    const items = rq.map((q) => `#${q.n} t${ms(q.t)}${q.status != null ? ' 応答' + q.status : ''}${q.openRequestsAtArrival > 1 ? ' 同時' + q.openRequestsAtArrival : ''}${closedMark(q)}`);
    let s = `要求${rq.length}件: ` + (items.length ? listCap(items, max).join(', ') : 'なし');
    if (rq.length > max && rq.length) s += ` 最後 t${ms(rq[rq.length - 1].t)}`;
    if (r.server.clientErrors.length) s += `; 解析できない要求${r.server.clientErrors.length}件(${r.server.clientErrors.map((c) => c.code).join(',')}、400 を返した)`;
    return s;
  },
  reqsPath(r, max) {
    if (!r.server) return '偽サーバーなし';
    const rq = r.server.requests;
    const items = rq.map((q) => `#${q.n} t${ms(q.t)} ${q.path} 応答${q.status ?? '-'}`);
    return `要求${rq.length}件: ` + listCap(items, max).join(', ');
  },
  intervals(r, max) {
    if (!r.server) return '';
    const ts = r.server.requests.map((q) => q.t);
    const iv = ts.slice(1).map((t, i) => ms(t - ts[i]));
    return `要求の間隔(ms): ${iv.length ? listCap(iv, max).join(', ') : 'なし'}`;
  },
  reqsBefore2000(r) {
    if (!r.server) return '';
    const c = r.calls.find((x) => x.what === 'close()' && x.why === 'op');
    const until = c ? c.t : 2000;
    const n = r.server.requests.filter((q) => q.t <= until).length;
    const after = r.server.requests.filter((q) => q.t > until).length;
    return `close() (t${ms(until)}) までの要求${n}件、その後${after}件`;
  },
  lei(r, max) {
    if (!r.server) return '';
    const items = r.server.requests.map((q) => {
      const hs = headerValues(q, 'last-event-id');
      return `#${q.n}${q.path !== '/stream' ? ' ' + q.path : ''} ` + (hs.length ? hs.map(showHeader).join(' + ') : 'なし');
    });
    let s = `Last-Event-ID: ${items.length ? listCap(items, max).join('; ') : '要求なし'}`;
    if (r.server.clientErrors.length) s += `; 解析できない要求の生バイト: ${r.server.clientErrors.map((c) => (c.rawPacketHex || '').slice(0, 120)).join(' | ')}`;
    return s;
  },
  hdrs1(r) {
    const q = r.server && r.server.requests[0];
    if (!q) return '要求なし';
    return `要求#1 ${q.method} ${q.path} 本文${q.bodyLength}バイト ヘッダー: ${q.rawHeaders.map((h) => `${h.name}: ${showHeader(h)}`).join('; ')}`;
  },
  accept(r) {
    const q = r.server && r.server.requests[0];
    if (!q) return '要求なし';
    const hs = headerValues(q, 'accept');
    return `要求#1 の Accept: ${hs.length ? hs.map(showHeader).join(' + ') : 'なし'}`;
  },
  xtest(r) {
    const q = r.server && r.server.requests[0];
    if (!q) return '要求なし';
    const hs = headerValues(q, 'x-test');
    return `要求#1 の X-Test: ${hs.length ? hs.map(showHeader).join(' + ') : 'なし'}`;
  },
  ready(r, max) {
    const items = r.readyState.map((s) => `${readyOf(s.value)}@${ms(s.t)}${s.phase !== 'op' ? '(後片付け)' : ''}`);
    // 三巡目で足した: 観測の窓の終わりの値をはっきり書く(「最後の readyState」を問う P35, P36, P38 など。後片付けの close() の後の値と分けるため)
    const opStates = r.readyState.filter((s) => s.phase === 'op');
    const last = opStates.length ? `; 窓の終わりの値 ${readyOf(opStates[opStates.length - 1].value)}` : '';
    return `readyState: ${items.length ? listCap(items, max).join('→') : '読めず'}${last}`;
  },
  calls(r, max) {
    const items = r.calls
      .filter((c) => !c.what.startsWith('on('))
      // 三巡目で直した: はじめは例外のときと、undefined 以外を返したとき(create を除く)しか書かず、
      // 「同期の例外がなかった」(P52)ことや「createEventStream が何を返したか」(P37, P56)が要約から読めなかった。
      // 例外がなければ「戻り <値>」を必ず書き、createEventStream の戻りは型の名前だけを書く。
      .map((c) => `${c.what}${c.why === 'teardown' ? '(後片付け)' : ''}@${ms(c.t)}${c.threw ? ' 例外 ' + fmt(c.threw) : c.returned ? ' 戻り ' + (c.what.startsWith('create') ? retType(c.returned) : fmt(c.returned)) : ''}`);
    const onFail = r.calls.filter((c) => c.what.startsWith('on(') && c.threw);
    let s = `呼び出し: ${items.length ? listCap(items, max).join('; ') : 'なし'}`;
    if (onFail.length) s += `; on の失敗${onFail.length}件`;
    const pend = r.promises.filter((p) => p.state === 'pending');
    if (r.promises.length) s += `; Promise ${r.promises.map((p) => `${p.what}:${p.state}`).join(',')}`;
    if (pend.length) s += '(上限までに決まらず)';
    return s;
  },
  sockets(r, max) {
    if (!r.server) return '';
    const items = r.server.sockets.map((s) => `接続${s.id} 開t${ms(s.openedAt)} 閉t${ms(s.closedAt)}(${closer(s.closedBy)})`);
    return `サーバー側の接続: ${items.length ? listCap(items, max).join(', ') : 'なし'}`;
  },
  exit(r) {
    const c = r.child;
    const close = r.calls.find((x) => x.what === 'close()' && x.why === 'op');
    const lo = r.leftover;
    return (
      `子: 終了コード${c.exitCode ?? '-'}${c.signal ? ' シグナル' + c.signal : ''}、${c.killedByHarness ? '強制の打ち切りで止めた' : '打ち切りなしに終わった'}、` +
      `close()@${close ? ms(close.t) : 'なし'}、確かめの後片付けで残った物を測った@${ms(lo.measuredAt)}、終了@${ms(c.exitAt)}` +
      (close && c.exitAt != null ? `(close() から${ms(c.exitAt - close.t)}ms、測ってから${lo.measuredAt != null ? ms(c.exitAt - lo.measuredAt) : '-'}ms)` : '')
    );
  },
  stderr(r) {
    const s = (r.child.stderr || '').trim();
    return `標準エラー: ${s ? jstr(s.slice(0, 160)) + (s.length > 160 ? '…' : '') : 'なし'}`;
  },
  uncaughtDetail(r) {
    const u = r.uncaught.map((x) => `uncaught(${x.origin}) ${fmt(x.error)}`);
    const ur = r.unhandledRejections.map((x) => `unhandledRejection ${fmt(x.reason)}`);
    return `未処理: ${[...u, ...ur].join('; ') || 'なし'}`;
  },
};

function retType(d) {
  if (!d) return '-';
  if (d.t === 'object' || d.t === 'error' || d.t === 'thenable') return `[${d.t === 'thenable' ? 'thenable ' : ''}${d.ctor || 'object'}]`;
  return fmt(d);
}
function registeredLabels(r) {
  const out = [];
  for (const c of r.calls) {
    const m = /^on\('(.+?)'\)(?: \[(.+)\])?$/.exec(c.what);
    if (m && !c.threw) out.push(m[2] || m[1]);
  }
  return out;
}
function closedMark(q) {
  const m = { 'server-cut': 'サ切', 'server-end': 'サ終', client: '部品', harness: '後片付け' }[q.closedBy];
  return m ? ` 閉:${m}@${ms(q.closedAt)}` : '';
}
function closer(by) {
  return { client: '部品側', server: 'サーバー側', harness: '後片付け' }[by] || by || '-';
}
function countBy(arr) {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) || 0) + 1);
  return [...m].map(([k, n]) => `${k}×${n}`).join(', ');
}

function summary(r) {
  const probe = PROBES[r.probe];
  const facts = probe ? probe.facts : ['events', 'reqs'];
  const notes = [];
  if (r.harnessErrors && r.harnessErrors.length) notes.push(`確かめの側の失敗: ${r.harnessErrors.map((e) => e.kind + ' ' + fmt(e.error || {})).join('; ')}`);
  // 二巡目で足した: process の警告と、P60 以外での標準エラーの有無(記録にはあったが要約に出ていなかった)
  if (r.warnings && r.warnings.length) notes.push(`process の警告${r.warnings.length}件: ${r.warnings.slice(0, 2).map((w) => fmt(w.warning)).join('; ')}`);
  if (!facts.includes('stderr') && r.child && (r.child.stderr || '').trim()) notes.push(`標準エラーあり(${r.child.stderr.trim().length}字、記録の child.stderr)`);
  if (r.server && r.server.scriptErrors && r.server.scriptErrors.length) notes.push(`偽サーバーの台本の失敗${r.server.scriptErrors.length}件`);
  for (const max of [Infinity, 10, 6, 4, 3, 2, 1]) {
    const parts = [...notes, ...facts.map((f) => FACTS[f](r, max)).filter(Boolean)];
    const s = cell(parts.join(' / '));
    if (clen(s) <= LIMIT) return s;
    if (max === 1) return [...s].slice(0, LIMIT - 1).join('') + '…';
  }
  return '';
}

function doneCell(r) {
  const d = r.done;
  if (d.withinLimit) return `はい(${ms(d.at)}ms)`;
  if (d.done) return `いいえ(${ms(d.at)}ms、上限${r.limitMs}ms を超えた)`;
  return 'いいえ';
}
function uncaughtCell(r) {
  const u = r.uncaught.map((x) => `uncaught(${x.origin}): ${fmt(x.error)}`);
  const ur = r.unhandledRejections.map((x) => `unhandledRejection: ${fmt(x.reason)}`);
  const all = [...u, ...ur];
  if (!all.length) return 'なし';
  const s = `${all.length}件: ${all.join('; ')}`;
  return clen(s) > 300 ? [...s].slice(0, 299).join('') + '…' : s;
}
function leftoverCell(r) {
  const lo = r.leftover;
  const c = r.child;
  const how = c.killedByHarness ? `子は自分で終わらず、${c.killAfterMs}ms で強制の打ち切り` : `子は打ち切りなしに終わった(終了コード${c.exitCode ?? '-'})`;
  // 二巡目で足した: 部品を読み込めなかった回は、残った物が「なし」でも部品を動かしていないことを書く
  const noRun = (r.harnessErrors || []).some((e) => e.kind === 'import-error') ? '部品を読み込めず、動かしていない。' : '';
  if (!lo.active) return `${noRun}測れず(測る前に子が終わったか止まった)。${how}`;
  if (noRun) return `${noRun}${lo.active.length ? countBy(lo.active) : 'なし'}。${how}`;
  const list = lo.active.length ? countBy(lo.active) : 'なし';
  const later = lo.activeLater ? `、${ms(lo.activeLaterAt - lo.measuredAt)}ms 後: ${lo.activeLater.length ? countBy(lo.activeLater) : 'なし'}` : '';
  return `${list}${later}。${how}`;
}

const rows = [['問い', '部品', '回', '上限までに終わったか', '未処理の例外・reject', '残った物', '観測の要約']];
for (const f of files) {
  const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  rows.push([r.probe, label, String(r.rep), doneCell(r), uncaughtCell(r), leftoverCell(r), summary(r)]);
}
process.stdout.write(rows.map((row) => row.map(cell).join('\t')).join('\n') + '\n');
