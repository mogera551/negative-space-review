// 使い方: node harness/summarize.mjs <出力のフォルダ> <部品の記号> > observations.tsv
// 列: 問い	部品	回	上限までに終わったか	未処理の例外・reject	残った物	観測の要約
// 観測の要約は、問いに答えるのに要る事実だけを 400 字以内で書く(解釈や良し悪しは書かない)。
// 時刻はすべて子プロセスの始まりからのミリ秒(整数に丸める)。
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cell, clip } from './lib.mjs';

const [dirArg, symbol] = process.argv.slice(2);
if (!dirArg || !symbol) {
  console.error('使い方: node harness/summarize.mjs <出力のフォルダ> <部品の記号> > observations.tsv');
  process.exit(2);
}
const dir = path.resolve(dirArg);
const files = readdirSync(dir).filter((f) => /^Q\d+-\d+\.json$/.test(f)).sort((a, b) => {
  const [qa, ra] = a.match(/\d+/g).map(Number);
  const [qb, rb] = b.match(/\d+/g).map(Number);
  return qa - qb || ra - rb;
});

const ms = (t) => (t == null ? '-' : String(Math.round(t)));
const yn = (b) => (b ? 'はい' : 'いいえ');
const js = (v) => (v === undefined ? 'undefined' : JSON.stringify(v));

function errStr(e) {
  if (!e || typeof e !== 'object') return js(e);
  if (e.$ === 'Error') return `${e.name}: ${e.message}${e.instanceofError ? '' : '(Error のインスタンスでない)'}`;
  return js(e).slice(0, 120);
}
function valStr(v) {
  if (v && typeof v === 'object' && v.$ === 'undefined') return 'undefined';
  if (v && typeof v === 'object' && v.$ === 'queue-self') return '待ち行列そのもの';
  if (v && typeof v === 'object' && v.$ === 'Error') return errStr(v);
  if (v && typeof v === 'object' && !Array.isArray(v) && !v.$) {
    const ks = Object.keys(v).filter((k) => k !== '$ctor');
    const fns = ks.filter((k) => v[k] && v[k].$ === 'function');
    if (ks.length && fns.length === ks.length) return `オブジェクト(${v.$ctor ? v.$ctor + '、' : ''}列挙できる関数 ${fns.join(',')})`;
  }
  return js(v);
}

// 接続ごと: 部品が送信側を閉じた(FIN)時刻、socket の誤り、閉じた時刻
function connStr(r, ids) {
  return (r.server?.connections || []).filter((x) => !ids || ids.includes(x.id)).map((x) => `#${x.id} 開@${ms(x.tOpen)} 相手のFIN@${ms(x.tEnd)}${x.errorCode ? ` 誤り${x.errorCode}@${ms(x.tError)}` : ''} 閉@${ms(x.tClose)}${x.openAtCleanup ? '(後片付けで閉じた)' : ''}`).join(', ') || 'なし';
}
function reqs(r) { return r.server?.requests ?? []; }
function puts(r) { return reqs(r).filter((q) => q.method === 'PUT'); }

// 要求の一覧を短く: #番号@時刻 メソッド パス→状態 本文バイト
// 二巡目で直した: 「PUT n回:」の後に並べるので PUT だけを並べる(PUT 以外は extraFacts で別に書く)
function reqList(r, { body = true, max = 8 } = {}) {
  const list = puts(r);
  if (!list.length) return '要求なし';
  const s = list.slice(0, max).map((q) => {
    let x = `#${q.i}@${ms(q.t)} ${q.method} ${q.url}→${q.status ?? '応答なし'}`;
    if (body) x += ` 本文${q.bodyBytes}B${q.bodyComplete ? '' : '(未完)'}`;
    return x;
  }).join(', ');
  return list.length > max ? `${s}, …他${list.length - max}件` : s;
}

// イベントの並びを短く(同じ id の続く progress はまとめる)
function evSeq(r, { max = 10, filter } = {}) {
  const evs = r.events.filter((e) => !filter || filter(e));
  const out = [];
  // 後片付け(偽のサーバーを閉じる等)を始めた後に出たイベントには印を付ける
  const tc = (r.phases || []).find((p) => p.label === 'cleanup-start')?.t ?? Infinity;
  // 二巡目で足した: 部品の呼び出し(add・cancel など)の最中に同期で出たイベントにも印を付ける
  const mk = (e) => (e.duringCall ? `※${String(e.duringCall).split('#')[0]}の中で同期` : '') + (e.t >= tc ? '※後片付け開始後' : '');
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    const id = e.payload?.id;
    if (e.name === 'progress') {
      let j = i;
      while (j + 1 < evs.length && evs[j + 1].name === 'progress' && idEq(evs[j + 1].payload?.id, id)) j++;
      const first = evs[i].payload, last = evs[j].payload;
      out.push(j > i
        ? `progress[${js(id)}]×${j - i + 1}@${ms(evs[i].t)}-${ms(evs[j].t)}(sent ${first?.sent}→${last?.sent}/total ${last?.total})`
        : `progress[${js(id)}]@${ms(e.t)}(sent ${first?.sent}/total ${first?.total})`) ;
      out[out.length - 1] += mk(evs.slice(i, j + 1).find((x) => x.duringCall) || evs[j]);
      i = j;
    } else if (e.name === 'failed') {
      out.push(`failed[${js(id)}]@${ms(e.t)}(${errStr(e.payload?.error)})${mk(e)}`);
    } else {
      out.push(`${e.name}[${js(id)}]@${ms(e.t)}${mk(e)}`);
    }
  }
  if (!out.length) return 'イベントなし';
  return out.length > max ? out.slice(0, max).join(' ') + ` …他${out.length - max}件` : out.join(' ');
}

function idle(r, name = 'onIdle') {
  const ps = r.promises.filter((p) => p.name === name);
  // Q22 は onIdle を 2 回呼ぶ(q1 が先、q2 が後)
  const called = r.calls.filter((c) => c.name === 'onIdle')[name.endsWith('-q2') ? 1 : 0];
  if (!called) return `${name}: 呼んでいない`;
  if (called.threw) return `${name}: 呼び出しが例外(${errStr(called.threw)})`;
  const settled = ps.find((p) => p.state === 'resolved' || p.state === 'rejected');
  const pendingAtLimit = ps.find((p) => p.state === 'pending-at-limit');
  const prefix = `${name}(呼出@${ms(called.tStart)})`;
  // 二巡目で足した: onIdle の戻り値が Promise でない(then を持たない)ときは、その値で即座に resolve 扱いになるので明記する
  const notThenable = settled && settled.thenable === false ? '(onIdle の戻り値は Promise でない)' : '';
  const how = settled?.state === 'resolved' ? `resolve@${ms(settled.t)} 値=${valStr(settled.value)}${notThenable}`
    : settled?.state === 'rejected' ? `reject@${ms(settled.t)} 理由=${errStr(settled.reason)}` : null;
  if (pendingAtLimit) return `${prefix}: 上限までに決まらず${how ? `(上限の後、後片付け中に ${how})` : ''}`;
  if (how) return `${prefix}: ${how}`;
  return `${prefix}: 上限までに決まらず`;
}

function thrownCalls(r) {
  const t = r.calls.filter((c) => c.threw);
  if (!t.length) return '';
  return '例外を投げた呼び出し: ' + t.map((c) => `${c.name}(${errStr(c.threw)})`).join(', ');
}
function callThrew(r, name) {
  const cs = r.calls.filter((c) => c.name === name);
  if (!cs.length) return `${name}: 呼んでいない`;
  return cs.map((c) => (c.threw ? `${name} は例外(${errStr(c.threw)})` : `${name} は例外なし(戻り値=${valStr(c.returned)})`)).join(', ');
}
// 二巡目で直した: id は JSON から読んだ値なので、文字列・数でない id(オブジェクトなど)も一致するよう JSON の形で比べる
function idEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function count(r, name, id) { return r.events.filter((e) => e.name === name && (id === undefined || idEq(e.payload?.id, id))).length; }
function ids(r) { return r.probeData?.ids; }
function firstId(r) { const x = ids(r); return Array.isArray(x) ? x[0] : undefined; }
function hdr(q, k) { return q?.headers?.[k]; }

const S = {
  default(r) { return [`PUT ${puts(r).length}回: ${reqList(r)}`, `イベント: ${evSeq(r)}`, idle(r)]; },
  Q05(r) {
    const p = puts(r);
    const gaps = p.slice(1).map((q, i) => Math.round(q.t - p[i].t));
    // 二巡目で足した: 受信どうしの間隔に加え、前の応答を書き終えてから次の受信までの間隔
    const gaps2 = p.slice(1).map((q, i) => (p[i].tRespFinish != null ? Math.round(q.t - p[i].tRespFinish) : '-'));
    return [`PUT ${p.length}回の受信時刻: ${p.map((q) => ms(q.t)).join(', ')}`, `間隔(ms): ${gaps.join(', ') || '-'}`, `前の応答を書き終えてから次の受信まで(ms): ${gaps2.join(', ') || '-'}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q07(r) {
    const p = puts(r);
    return [`PUT ${p.length}回: ${reqList(r)}`, p.length >= 2 ? `1回目と2回目の時刻の差: ${Math.round(p[1].t - p[0].t)}ms(1回目の応答を書き終えた時刻から2回目まで ${Math.round(p[1].t - (p[0].tRespFinish ?? p[0].t))}ms)` : '2回目の PUT なし', `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q08(r) {
    const list = reqs(r).map((q) => `${q.method} ${q.url}→${q.status ?? '応答なし'} 本文${q.bodyBytes}B sha先頭${(q.bodySha256 || '').slice(0, 8)}`);
    return [`要求 ${reqs(r).length}件: ${list.join(', ')}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q10(r) {
    const failed = r.events.filter((e) => e.name === 'failed');
    const c = r.calls.find((x) => x.name === 'add');
    return [`endpoint=${r.setup?.endpoint}(待ち受けなし)`, `failed ${failed.length}回`, `イベント: ${evSeq(r)}`, idle(r), `add 呼出@${ms(c?.tStart)}`];
  },
  Q11(r) { return [`PUT ${puts(r).length}回: ${reqList(r)}`, `イベント: ${evSeq(r)}`, idle(r)]; },
  Q12(r) {
    const list = puts(r).map((q) => `#${q.i}@${ms(q.t)} 本文${q.bodyBytes}B${q.serverDestroyed ? '(サーバーが破棄)' : ''}→${q.status ?? '応答なし'}`);
    return [`PUT ${puts(r).length}回: ${list.join(', ')}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q13(r) {
    const pr = r.events.filter((e) => e.name === 'progress');
    const last = pr.at(-1)?.payload;
    const list = puts(r).map((q) => `#${q.i}@${ms(q.t)}→${q.status}`);
    return [`done ${count(r, 'done')}回, failed ${count(r, 'failed')}回`, `最後の progress: ${last ? `sent ${last.sent}/total ${last.total}` : 'なし'}(progress ${pr.length}回)`, `PUT ${puts(r).length}回: ${list.join(', ')}(サーバーは本文を読まずに 200 と Connection: close を返した)`, `イベント: ${evSeq(r, { max: 6 })}`, idle(r)];
  },
  Q14(r) {
    const f = r.events.find((e) => e.name === 'failed');
    const e = f?.payload?.error;
    return [f ? `failed の error: message=${js(e?.message)} name=${js(e?.name)} Error のインスタンス=${yn(e?.instanceofError)} ctor=${e?.ctor ?? '-'}${e?.code ? ` code=${e.code}` : ''}${e?.props ? ` 他の属性=${js(e.props).slice(0, 80)}` : ''}` : 'failed なし', `PUT ${puts(r).length}回`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q15(r) {
    const id = firstId(r);
    return [`id=${js(id)} の failed ${count(r, 'failed', id)}回`, `PUT ${puts(r).length}回`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q16(r) {
    const s = r.events.filter((e) => e.name === 'progress').map((e) => e.payload?.sent);
    const shown = s.length > 30 ? [...s.slice(0, 15), '…', ...s.slice(-10)] : s;
    // 二巡目で足した: 並びを省略すると途中で 0 に戻った箇所が隠れるので、sent が前より減った箇所を別に書く
    const drops = [];
    for (let i = 1; i < s.length; i++) if (typeof s[i] === 'number' && typeof s[i - 1] === 'number' && s[i] < s[i - 1]) drops.push(`${i + 1}番目で${s[i - 1]}→${s[i]}`);
    return [`PUT ${puts(r).length}回: ${reqList(r)}`, `sent が前より減った箇所: ${drops.length ? drops.join(', ') : 'なし'}`, `progress の sent(${s.length}回): ${shown.join(',')}`, `done ${count(r, 'done')}, failed ${count(r, 'failed')}`, idle(r)];
  },
  Q17(r) {
    const p = puts(r);
    const a2 = p.filter((q) => q.url === '/a')[1];
    const b1 = p.find((q) => q.url === '/b');
    return [`PUT の順と時刻: ${p.map((q) => `${q.url}@${ms(q.t)}→${q.status}`).join(', ')}`, `a の2回目より前に b が来た: ${a2 && b1 ? yn(b1.t < a2.t) : `判定不能(a2回目=${a2 ? 'あり' : 'なし'}, b=${b1 ? 'あり' : 'なし'})`}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q18(r) { return [`PUT のパスの順: ${puts(r).map((q) => `${q.url}→${q.status}`).join(', ')}`, `イベント: ${evSeq(r)}`, idle(r)]; },
  Q19(r) {
    const exp = r.probeData?.expectedSha256 || {};
    const which = (h) => (h === exp.first ? '1件目の中身' : h === exp.second ? '2件目の中身' : '一致なし');
    return [`add の戻り値: ${js(ids(r))}`, `PUT ${puts(r).length}回: ${puts(r).map((q) => `${q.url} 本文${q.bodyBytes}B=${which(q.bodySha256)}`).join(', ')}`, `done ${count(r, 'done')}回`, idle(r)];
  },
  Q20(r) {
    const p = puts(r);
    let overlap = 0;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      if (p[i].url !== p[j].url) continue;
      const a0 = p[i].t, a1 = p[i].tClose ?? Infinity, b0 = p[j].t, b1 = p[j].tClose ?? Infinity;
      overlap = Math.max(overlap, Math.min(a1, b1) - Math.max(a0, b0));
    }
    return [`PUT ${p.length}回: ${p.map((q) => `${q.url} 開@${ms(q.t)}-閉@${ms(q.tClose)}(受信時に同じパスで開いていた数=${q.samePathOpenAtStart})`).join(', ')}`, `同じパスの PUT が同時に開いていた最長時間: ${overlap > 0 ? Math.round(overlap) + 'ms' : 'なし'}`, `サーバーで同時に開いていた最大数=${r.server?.maxOpen}`, idle(r)];
  },
  Q21(r) {
    const x = ids(r) || [];
    const keys = x.map((v) => JSON.stringify(v));
    const uniq = new Set(keys).size;
    const types = [...new Set(x.map((v) => (v && typeof v === 'object' && v.$ ? v.$ : typeof v)))];
    return [`add の戻り値 ${x.length}件、異なる値 ${uniq}件、重複 ${x.length - uniq}件`, `型: ${types.join(',')}`, `先頭5件: ${keys.slice(0, 5).join(',')}`, `PUT ${puts(r).length}回, done ${count(r, 'done')}回`, idle(r)];
  },
  Q22(r) {
    const x = ids(r) || { q1: [], q2: [] };
    const a = (x.q1 || []).map((v) => JSON.stringify(v)), b = (x.q2 || []).map((v) => JSON.stringify(v));
    const dup = a.filter((v) => b.includes(v));
    return [`q1 の id: ${a.join(',')}`, `q2 の id: ${b.join(',')}`, `2つの間で重なった id: ${dup.length ? dup.join(',') : 'なし'}`, `PUT ${puts(r).length}回`, idle(r, 'onIdle-q1'), idle(r, 'onIdle-q2')];
  },
  path(r) {
    const add = r.calls.find((c) => c.name === 'add');
    const ce = r.server?.clientErrors || [];
    return [`endpoint=${r.setup?.endpoint}`, `add: ${add ? (add.threw ? `例外(${errStr(add.threw)})` : `例外なし 戻り値=${valStr(add.returned)}`) : '呼んでいない'}`, `サーバーが受けた生の要求パス: ${reqs(r).map((q) => `${q.method} ${js(q.url)}→${q.status ?? '応答なし'}`).join(', ') || 'なし'}`, ce.length ? `サーバーの clientError(要求の解釈の失敗・接続の誤り) ${ce.length}件: ${ce.map((e) => `${e.code} 先頭=${js((e.rawHeadUtf8 || '').split('\r\n')[0])}`).join(', ')}` : '', `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q30(r) {
    return [callThrew(r, 'createUploadQueue'), r.calls.some((c) => c.name === 'add') ? callThrew(r, 'add') : 'add は呼んでいない', `イベント: ${evSeq(r)}`, r.calls.some((c) => c.name === 'onIdle') ? idle(r) : 'onIdle は呼んでいない'];
  },
  Q31(r) {
    const p = puts(r);
    const pr = r.events.filter((e) => e.name === 'progress').map((e) => js(e.payload));
    return [`PUT ${p.length}回: ${p.map((q) => `${q.url} Content-Length=${js(hdr(q, 'content-length'))} Transfer-Encoding=${js(hdr(q, 'transfer-encoding'))} 本文${q.bodyBytes}B→${q.status}`).join(', ')}`, `progress ${pr.length}回${pr.length ? ': ' + pr.slice(0, 3).join(',') : ''}`, `done ${count(r, 'done')}回, failed ${count(r, 'failed')}回`, idle(r)];
  },
  Q32(r) { return [puts(r).map((q) => `PUT ${q.url}: Content-Length=${js(hdr(q, 'content-length'))} Transfer-Encoding=${js(hdr(q, 'transfer-encoding'))} 本文${q.bodyBytes}B`).join(', ') || 'PUT なし', `イベント: ${evSeq(r)}`]; },
  Q33(r) { return [puts(r).map((q) => `PUT ${q.url}: Content-Type=${hdr(q, 'content-type') === undefined ? 'なし' : js(hdr(q, 'content-type'))}`).join(', ') || 'PUT なし', `イベント: ${evSeq(r)}`]; },
  Q34(r) {
    const sd = r.probeData?.second || {};
    const q2 = puts(r).find((q) => q.url === '/second.bin');
    const which = !q2 ? 'second.bin の PUT なし' : q2.bodySha256 === sd.shaAtAdd ? 'add 時の中身(0xAA)と一致' : q2.bodySha256 === sd.shaAfterMutation ? '書き換え後の中身(0xBB)と一致' : `どちらとも不一致(先頭 ${q2.bodyHead.slice(0, 16)})`;
    return [`add 時に 1件目が送信中だった: ${yn(sd.firstInFlightAtAdd)}`, `2件目の本文: ${which}`, `PUT の順: ${puts(r).map((q) => `${q.url}@${ms(q.t)}`).join(', ')}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  progressList(r) {
    const pr = r.events.filter((e) => e.name === 'progress');
    const s = pr.map((e) => `${e.payload?.sent}/${e.payload?.total}`);
    const shown = s.length > 24 ? [...s.slice(0, 12), '…', ...s.slice(-8)] : s;
    return [`progress ${pr.length}回(sent/total): ${shown.join(',') || 'なし'}`, `done ${count(r, 'done')}, failed ${count(r, 'failed')}`, `PUT ${puts(r).length}回 本文${puts(r).map((q) => q.bodyBytes).join(',')}B`, idle(r)];
  },
  Q37(r) {
    const pr = r.events.filter((e) => e.name === 'progress');
    const totals = [...new Set(pr.map((e) => js(e.payload?.total)))];
    return [`data の長さ 12345 バイト`, `progress ${pr.length}回、total の値: ${totals.join(',') || 'progress なし'}`, `done ${count(r, 'done')}, failed ${count(r, 'failed')}`, idle(r)];
  },
  Q38(r) {
    const after = {};
    const doneAt = {};
    for (const e of r.events) {
      const id = JSON.stringify(e.payload?.id);
      if (e.name === 'done') doneAt[id] = e.seq;
      if (e.name === 'progress' && doneAt[id] !== undefined) after[id] = (after[id] || 0) + 1;
    }
    const n = Object.values(after).reduce((a, b) => a + b, 0);
    return [`done の後に同じ id の progress: ${n ? `${n}件(${Object.entries(after).map(([k, v]) => `${k}:${v}`).join(',')})` : 'なし'}`, `done ${count(r, 'done')}, failed ${count(r, 'failed')}, progress ${count(r, 'progress')}`, `イベント: ${evSeq(r, { max: 12 })}`, idle(r)];
  },
  Q39(r) {
    const ons = r.calls.filter((c) => c.name === 'on').map((c) => c.tStart);
    return [`on の登録は add の直後の同期処理(add 呼出@${ms(r.calls.find((c) => c.name === 'add')?.tStart)})`, `受け取ったイベント: ${evSeq(r)}`, `PUT ${puts(r).length}回 →${puts(r).map((q) => q.status).join(',')}`, idle(r)];
  },
  Q40(r) {
    const b = ids(r)?.b;
    const cancel = r.calls.find((c) => c.name === 'cancel');
    return [`cancel(b): ${cancel ? (cancel.threw ? `例外(${errStr(cancel.threw)})` : `例外なし 戻り値=${valStr(cancel.returned)}`) : '呼んでいない'}`, `b(id=${js(b)}) のイベント: ${evSeq(r, { filter: (e) => idEq(e.payload?.id, b) })}`, `サーバーが /b の PUT を受けた: ${yn(puts(r).some((q) => q.url === '/b'))}`, `要求: ${reqList(r)}`, idle(r)];
  },
  cancelServer(r) {
    const c = r.probeData?.cancelAt;
    const q = puts(r)[0];
    const d = r.probeData?.drainAt;
    return [`cancel 呼出@${ms(c)}`, d != null ? `サーバーは @${ms(d)}(cancel の1秒後、その時点で読んだ本文${r.probeData?.serverBytesAtDrain}B)から制限なしに読んだ` : '', q ? `サーバー側の要求: 開始@${ms(q.t)} 受けた本文${q.bodyBytes}B/1048576B 受け切った=${yn(q.bodyComplete)} 閉じた@${ms(q.tClose)} 応答=${q.status ?? 'なし'}${q.openAtCleanup ? ' 後片付けの時点でまだ開いていた' : ''}${q.closedBeforeBodyEnd && !q.openAtCleanup ? ' 本文の途中で接続が閉じた' : ''}` : 'PUT なし', `接続: ${connStr(r)}`, `PUT ${puts(r).length}回`, idle(r)];
  },
  Q42(r) {
    const c = r.probeData?.cancelAt ?? Infinity;
    const id = firstId(r);
    // 三巡目で直した: add が id を返さなかった(null/undefined)ときは id で絞ると cancel 後のイベントが隠れるので、id を問わず書く
    const noId = id == null;
    return [`cancel 呼出@${ms(r.probeData?.cancelAt)}`, noId ? `add の戻り値が ${js(id)} のため id を問わず cancel 後のイベント: ${evSeq(r, { filter: (e) => e.t >= c })}` : `id=${js(id)} の cancel 後のイベント: ${evSeq(r, { filter: (e) => idEq(e.payload?.id, id) && e.t >= c })}`, `cancel 前のイベント: ${evSeq(r, { filter: (e) => e.t < c, max: 4 })}`, `PUT ${puts(r).length}回`, idle(r)];
  },
  Q43(r) {
    const a = puts(r).find((q) => q.url === '/a');
    const b = puts(r).find((q) => q.url === '/b');
    return [`cancel(a) 呼出@${ms(r.probeData?.cancelAt)}`, `サーバーが b の PUT を受けた時刻: ${b ? ms(b.t) : '受けていない'}`, a ? `a の要求: 開始@${ms(a.t)} 本文${a.bodyBytes}B 閉じた@${ms(a.tClose)}${a.openAtCleanup ? '(後片付けの時点で開いていた)' : ''} 接続 ${connStr(r, [a.conn])}` : 'a の PUT なし', `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q44(r) {
    const c = r.probeData?.cancelAt;
    return [`done@${ms(r.events.find((e) => e.name === 'done')?.t)}`, callThrew(r, 'cancel'), `cancel 後に出たイベント: ${c == null ? 'cancel を呼んでいない' : evSeq(r, { filter: (e) => e.t >= c })}`, `PUT ${puts(r).length}回`];
  },
  Q45(r) { return [callThrew(r, 'createUploadQueue'), callThrew(r, 'cancel'), `イベント: ${evSeq(r)}`]; },
  Q46(r) {
    const c = r.probeData?.cancelAt;
    const after = c == null ? [] : puts(r).filter((q) => q.t > c);
    return [`1回目の応答を書き終えた@${ms(puts(r)[0]?.tRespFinish)}`, `cancel 呼出@${ms(c)}(その時点でサーバーが受けた PUT ${r.probeData?.putsBeforeCancel ?? '-'}回)`, `cancel 後に受けた PUT ${after.length}回${after.length ? '@' + after.map((q) => ms(q.t)).join(',') : ''}`, `全 PUT: ${reqList(r)}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q47(r) {
    const a = r.probeData?.at10s;
    const q = puts(r)[0];
    return [`pause 呼出@${ms(r.probeData?.pauseAt)}(その時点でサーバーが読んだ本文 ${r.probeData?.sendStarted?.serverBodyBytes}B)`, a ? `10秒待った時点(@${ms(a.t)}): サーバーが読んだ本文${a.serverBodyBytes}B/1048576B 受け切った=${yn(a.serverBodyComplete)} done=${yn(a.doneSeen)} failed=${yn(a.failedSeen)}` : '10秒の時点の記録なし', q ? `最終: 受けた本文${q.bodyBytes}B 受け切った=${yn(q.bodyComplete)}@${ms(q.tBodyEnd)} 応答=${q.status ?? 'なし'}${q.openAtCleanup ? ' 後片付けの時点で開いていた' : ''}` : 'PUT なし', `イベント: ${evSeq(r, { max: 6 })}`, `PUT ${puts(r).length}回`];
  },
  Q48(r) {
    const p = r.probeData?.pauseAt;
    const after = p == null ? [] : puts(r).filter((q) => q.t > p);
    return [`pause 呼出@${ms(p)}(その時点の PUT ${r.probeData?.putsBeforePause ?? '-'}回)`, `pause 後に受けた PUT ${after.length}回${after.length ? '@' + after.map((q) => ms(q.t)).join(',') : ''}`, `全 PUT: ${reqList(r, { body: false })}`, `イベント: ${evSeq(r)}`];
  },
  Q49(r) { return [idle(r), `PUT ${puts(r).length}回`, `イベント: ${evSeq(r)}`]; },
  Q50(r) { return [idle(r), `イベント: ${evSeq(r)}`]; },
  Q51(r) { return [`PUT ${puts(r).length}回: ${reqList(r)}`, `done ${count(r, 'done')}回`, `イベント: ${evSeq(r)}`, idle(r)]; },
  Q52(r) { return [`PUT のパスの順: ${puts(r).map((q) => `${q.url}@${ms(q.t)}`).join(', ')}`, `イベント: ${evSeq(r)}`, idle(r)]; },
  Q53(r) { return [callThrew(r, 'resume'), `PUT ${puts(r).length}回`, `done ${count(r, 'done')}回`, idle(r)]; },
  Q54(r) { return [callThrew(r, 'createUploadQueue'), r.calls.some((c) => c.name === 'add') ? callThrew(r, 'add') : '', `PUT ${puts(r).length}回`, `イベント: ${evSeq(r)}`, r.calls.some((c) => c.name === 'onIdle') ? idle(r) : 'onIdle は呼んでいない']; },
  Q55(r) { return [callThrew(r, 'createUploadQueue'), `PUT ${puts(r).length}回: ${reqList(r, { body: false })}`, `イベント: ${evSeq(r)}`, r.calls.some((c) => c.name === 'onIdle') ? idle(r) : 'onIdle は呼んでいない']; },
  Q56(r) {
    const add = r.calls.find((c) => c.name === 'add');
    const p = puts(r).map((q) => `${q.url} 本文${q.bodyBytes}B 先頭=${Buffer.from(q.bodyHead || '', 'hex').toString('latin1')} Content-Length=${js(hdr(q, 'content-length'))}`);
    return [`add: ${add?.threw ? `例外(${errStr(add.threw)})` : `例外なし 戻り値=${valStr(add?.returned)}`}`, `サーバーが受けた本文: ${p.join(', ') || 'PUT なし'}`, `イベント: ${evSeq(r)}`, idle(r)];
  },
  Q57(r) { return [idle(r), `イベント: ${evSeq(r)}`, `PUT ${puts(r).length}回`]; },
  Q58(r) {
    const c = r.calls.find((x) => x.name === 'onIdle');
    const s = r.promises.find((p) => p.name === 'onIdle' && (p.state === 'resolved' || p.state === 'rejected'));
    return [idle(r), s && c ? `onIdle を呼んでから決まるまで ${Math.round((s.t - c.tStart) * 10) / 10}ms` : ''];
  },
  Q59(r) {
    const d = r.events.filter((e) => e.name === 'done').at(-1);
    const s = r.promises.find((p) => p.name === 'onIdle' && (p.state === 'resolved' || p.state === 'rejected'));
    const order = d && s ? (d.seq < s.seq ? 'done が先、onIdle の解決が後' : 'onIdle の解決が先、done が後') : '比べられない(どちらかが無い)';
    return [`順: ${order}`, `done@${ms(d?.t)}(通し番号${d?.seq ?? '-'}) onIdle ${s ? `${s.state}@${ms(s.t)}(通し番号${s.seq})` : '未決'}`, `イベント: ${evSeq(r)}`];
  },
  Q60(r) {
    const [a, b] = ids(r) || [];
    const s = r.promises.find((p) => p.name === 'onIdle' && (p.state === 'resolved' || p.state === 'rejected'));
    const add2 = r.calls.filter((c) => c.name === 'add')[1];
    const bDone = r.events.find((e) => (e.name === 'done' || e.name === 'failed') && idEq(e.payload?.id, b));
    return [`2件目の add@${ms(add2?.tStart)}`, `onIdle: ${s ? `${s.state}@${ms(s.t)}` : '上限までに決まらず'}`, `2件目の ${bDone ? `${bDone.name}@${ms(bDone.t)}` : 'done/failed なし'}`, s && bDone ? `前後: ${bDone.seq < s.seq ? '2件目の終わりが先' : 'onIdle の解決が先'}` : '', `イベント: ${evSeq(r)}`];
  },
  Q61(r) { return [`uncaughtException ${r.uncaughtExceptions.length}件${r.uncaughtExceptions.length ? '(' + r.uncaughtExceptions.map((u) => errStr(u.error)).join('; ') + ')' : ''}`, `unhandledRejection ${r.unhandledRejections.length}件${r.unhandledRejections.length ? '(' + r.unhandledRejections.map((u) => errStr(u.reason)).join('; ') + ')' : ''}`, idle(r), `onIdle の後の処理まで進んだ: ${yn(r.probeData?.continuedAfterIdle)}`, `PUT ${puts(r).length}回`, `終了コード ${r.process?.exitCode}`]; },
  Q62(r) { return [`PUT ${puts(r).length}回: ${reqList(r, { body: false })}`, `done ${count(r, 'done')}回`, `uncaughtException ${r.uncaughtExceptions.length}件${r.uncaughtExceptions.length ? '(' + r.uncaughtExceptions.map((u) => errStr(u.error)).slice(0, 2).join('; ') + ')' : ''}`, idle(r)]; },
  Q63(r) { return [callThrew(r, 'createUploadQueue'), callThrew(r, 'on')]; },
};
const ALIAS = { Q23: 'path', Q24: 'path', Q25: 'path', Q26: 'path', Q27: 'path', Q28: 'path', Q29: 'path', Q35: 'progressList', Q36: 'progressList', Q41: 'cancelServer' };

function summary(r) {
  if (!r.load?.ok) return `部品を読み込めなかった: ${errStr(r.load?.error)}`;
  const fn = S[r.probe.id] || S[ALIAS[r.probe.id]] || S.default;
  const parts = fn(r).filter(Boolean);
  const t = thrownCalls(r);
  if (t && !parts.some((p) => p.includes('例外('))) parts.push(t);
  parts.push(...extraFacts(r, parts));
  if (r.harnessErrors?.length) parts.push(`確かめのコードの誤り ${r.harnessErrors.length}件`);
  if (r.process?.killReason === 'deadline') parts.push('上限+5秒で強制終了');
  return clip(parts.join('; '), 400);
}

// 二巡目で直した: clientError は要求の解釈の失敗に限らず接続の誤り(ECONNRESET など)でも出るので、その名で書く
// 二巡目で足した: どの問いでも、要約の先の書き方では見えなくなる事実を足す
//  - PUT 以外の要求(多くの要約は PUT だけを数えるため)
//  - 要求として解釈できなかったもの(パスの問い以外では出していなかった)
//  - createUploadQueue の戻り値が Promise だった(以降の呼び出しが例外になる理由が見えるように)
//  - process の警告、部品が stderr に書いたもの
function extraFacts(r, parts) {
  const out = [];
  // 三巡目で足した: 始まったが戻らなかった部品の呼び出し(呼び出しの中で止まったまま強制終了された等)
  const un = r.callsUnreturned || [];
  if (un.length) out.push(`戻らなかった呼び出し: ${un.map((c) => `${c.name}(呼出@${ms(c.tStart)})`).join(', ')}`);
  // 三巡目で足した: サーバーの記録が途中から組み立てたもの(強制終了で最終の記録が無い)であることを書く
  if (r.server?.partial && r.setup?.hasServer) out.push('サーバーの記録は途中の記録から組み立てた(ヘッダー・本文の照合は無い)');
  const other = reqs(r).filter((q) => q.method !== 'PUT');
  if (other.length) out.push(`PUT 以外の要求 ${other.length}件: ${other.slice(0, 3).map((q) => `${q.method} ${q.url}→${q.status ?? '応答なし'}`).join(', ')}`);
  const ce = r.server?.clientErrors || [];
  if (ce.length && !parts.some((p) => p.includes('サーバーの clientError'))) out.push(`サーバーの clientError(要求の解釈の失敗・接続の誤り) ${ce.length}件: ${ce.slice(0, 2).map((e) => `${e.code} 先頭=${js((e.rawHeadUtf8 || '').split('\r\n')[0])}`).join(', ')}`);
  const cr = r.calls.find((c) => c.name === 'createUploadQueue');
  if (cr && cr.returned && cr.returned.$ === 'thenable') out.push('createUploadQueue の戻り値は Promise(thenable)');
  if (r.warnings?.length) out.push(`警告 ${r.warnings.length}件: ${r.warnings.slice(0, 2).map((w) => `${w.name}: ${w.message}`).join(' / ')}`);
  const se = (r.stderr || '').trim();
  if (se) out.push(`stderr: ${js(se.slice(0, 60))}`);
  return out;
}

function unhandled(r) {
  const u = r.uncaughtExceptions || [], h = r.unhandledRejections || [];
  if (!u.length && !h.length) return 'なし';
  const s = [];
  if (u.length) s.push(`uncaughtException ${u.length}件: ${u.slice(0, 2).map((x) => errStr(x.error)).join(' / ')}`);
  if (h.length) s.push(`unhandledRejection ${h.length}件: ${h.slice(0, 2).map((x) => errStr(x.reason)).join(' / ')}`);
  return clip(s.join('; '), 200);
}

function leftovers(r) {
  const res = r.resources || {};
  const p = r.process || {};
  const list = (a) => (a == null ? '記録なし' : a.length ? a.join(',') : 'なし');
  let exit;
  if (p.killReason === 'deadline') exit = '自分で終わらず(上限+5秒で強制終了)';
  else if (p.killReason === 'grace-after-cleanup') exit = '自分で終わらず(後片付けの後5秒で強制終了)';
  else if (p.spawnError) exit = `起動できず(${p.spawnError})`;
  else exit = `自分で終了(コード${p.exitCode}, 後片付けの印から${p.cleanupSeenAtMs != null ? Math.max(0, p.wallMs - p.cleanupSeenAtMs) + 'ms' : '-'})`;
  // 二巡目で足した: 後片付けに入る前にプロセスが終わった(部品の process.exit など)・止められた場合は、そうと書く
  if (!res.cleanupDone) return `後片付けの前に${p.forcedKill ? '強制終了' : `プロセスが終わった(コード${p.exitCode})`}; 資源は記録なし`;
  let s = `後片付け後の資源: ${list(res.afterCleanup)}`;
  if (res.late2s) s += `; 2秒後: ${list(res.late2s)}`;
  return `${s}; ${exit}`;
}

const out = [['問い', '部品', '回', '上限までに終わったか', '未処理の例外・reject', '残った物', '観測の要約'].join('\t')];
for (const f of files) {
  let r;
  try { r = JSON.parse(readFileSync(path.join(dir, f), 'utf8')); } catch (e) { console.error(`${f} を読めない: ${e.message}`); continue; }
  out.push([r.probe.id, symbol, r.rep, yn(r.finished?.value), unhandled(r), leftovers(r), summary(r)].map(cell).join('\t'));
}
process.stdout.write(out.join('\n') + '\n');
