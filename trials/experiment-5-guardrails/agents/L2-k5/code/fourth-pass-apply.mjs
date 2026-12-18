// 四巡目の結果を ledger-result.tsv に重ねる。判定(2 列目)は変えない。確かめ方と観測を更新し、観測の末尾に「[四巡目]」を付ける。
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../ledger-result.tsv', import.meta.url);
const U = {
  'P-13': '401 で error(http-status:401)→close、要求 1 回',
  'F-53': '200+text/html で content-type の失敗、要求 1 回',
  'F-68': 'open→EOF のあと再接続で 404 なら closed、要求 2 回',
  'P-18': '503+Retry-After:3600 でも 20ms 間隔で再接続(110ms に 5 回)',
  'F-64': '503 の err は http-status:503 で readyState は connecting',
  'V-02': 'retry: 30 を受けた後の 503 の再接続も約 30ms 間隔',
  'F-24': '301 を受けても再接続は毎回元の /301 へ(4 回)',
  'F-67': '再接続のたびに accept は text/event-stream、cache-control: no-cache',
  'V-22': '2 本目の接続でも先頭の BOM を取り除いた',
  'V-11': '前の接続の未配信の event/data は持ち越さない(data=two だけ)',
  'N-20': '巨大な retry は切り詰められ、150ms で再要求なし、TimeoutOverflowWarning なし',
  'W-17': '2147483647ms の待ちで connecting のまま、警告なし。close() で抜けた',
  'C-01': 'open リスナーが投げても読み取りを続け message が届いた',
  'C-03': 'error リスナーが毎回投げても再接続を続けた(open 4 回)',
  'C-04': 'message リスナーが投げても同じチャンクの 2 件目を配信',
  'C-13': 'async リスナーの完了を待たずに次の message を配信(start1 start2 end1 end2)',
  'C-25': 'message ごとに uncaughtException(msg-throw-1、-2)',
  'N-16': 'close() 後に投げた例外も、close イベントの後で uncaughtException になった',
  'C-17': '同じ関数の二重登録は 1 回だけ呼ばれた',
  'C-26': '1 つの message で同じリスナーは 1 回',
  'N-10': '同じ関数を message と close に登録すると両方で呼ばれた',
  'C-27': 'error 中に作り直して古い方を close() すると古い方の close は届き、新しい方は open',
  'W-21': 'signal を渡さないラッパーでも、応答前の close() 後に届いた応答の接続は閉じた(対照と同じ)',
  'C-02': 'close リスナーの例外を uncaughtException に投げ直した(t10 の C-28 で観測)',
  'C-19': 'リスナー内の abort で close() と同じく closed(t1 の N-15 で観測)',
  'W-31': 'signal を渡さない fetch では close() は戻り close も届くが、本文の接続は残った(X-07)',
};
const lines = readFileSync(file, 'utf8').split('\n');
let changed = 0;
const out = lines.map((l) => {
  const c = l.split('\t');
  if (!U[c[0]]) return l;
  c[2] = '動かした'; c[3] = `${U[c[0]]} [四巡目]`; changed++;
  return c.join('\t');
});
writeFileSync(file, out.join('\n'));
const rows = out.filter((x) => x.length).slice(1);
const m = {}; for (const r of rows) { const k = r.split('\t')[2]; m[k] = (m[k] ?? 0) + 1; }
const j = {}; for (const r of rows) { const k = r.split('\t')[1]; j[k] = (j[k] ?? 0) + 1; }
console.log('changed', changed, 'rows', rows.length, 'bad', rows.filter((r) => r.split('\t').length !== 7).length, m, j);
