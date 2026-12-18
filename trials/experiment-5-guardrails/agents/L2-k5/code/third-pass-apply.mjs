// 三巡目の結果を ledger-result.tsv に重ねる。判定(2 列目)は変えない。確かめ方と観測だけを更新し、観測の末尾に「[三巡目]」を付ける。
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../ledger-result.tsv', import.meta.url);
const U = {
  'S-04': 'ws:/file:/data: は SyntaxError',
  'S-05': 'URL オブジェクトの ftp: も SyntaxError',
  'S-08': '空白入りの名前は TypeError',
  'S-16': 'Map は受理',
  'S-17': 'Symbol キーは TypeError、継承したプロパティは受理(送らない)',
  'S-20': 'NaN は RangeError', 'S-21': '-1 は RangeError', 'S-22': '1.5 は RangeError', 'S-23': 'Infinity は RangeError',
  'S-24': "'3000' は TypeError", 'S-25': '3000n は TypeError', 'S-26': 'new Number(3000) は TypeError',
  'S-29': 'null は TypeError',
  'F-58': '不正 url+中止済み signal で SyntaxError', 'F-59': '不正 headers+不正 signal で headers の TypeError', 'F-60': '中止済み signal+retryMs -1 で RangeError',
  'F-37': 'on の連鎖は TypeError(戻り値 undefined)', 'S-52': "'Message' は TypeError", 'S-53': 'handleEvent オブジェクトは TypeError',
  'N-09': '中止済み signal: 戻った時点で close 未配信、後で 1 回、要求なし',
  'F-65': '12 本で共有した signal の中止で 12 本とも closed、close 各 1 回、警告なし',
  'N-12': 'close() と abort を同じ周回で close 1 回',
  'C-24': '利用者の abort リスナーが先なら readyState は open のまま',
  'N-23': 'CLOSED 後の中止で何も起きず close 1 回',
  'C-29': '配信中に自分を再登録しても二重にならない',
  'C-30': 'open 中に登録した message リスナーは最初の message から呼ばれた',
  'C-11': "'close' 中に登録した g は呼ばれない",
  'C-20': '文字列の throw をそのまま uncaughtException に投げ直した',
  'V-20': '同じ err を渡し、1 つ目の書き換えが 2 つ目に見えた',
  'N-13': 'error リスナーなしでも例外なく再接続(open 5 回)',
  'N-17': '型 close/open/error は message で届き readyState は open のまま',
  'N-14': '「id」で空にした後は利用者の値も送らない(user→なし→なし)',
  'S-42': '「id」だけで Last-Event-ID なし、message に id なし',
  'S-49': 'charset=latin1 でも UTF-8 で é',
  'S-50': 'NBSP 付きは content-type の失敗で CLOSED',
  'V-08': '配信後も ID バッファは 1 のまま',
  'V-09': 'data なしのブロックも lastEventId を持つ dispatch',
  'V-10': 'data なしブロックの event x は次に持ち越さない',
  'S-30': 'retry: -1 は無視', 'S-32': 'retry: 「5 」は無視', 'S-33': 'retry:  1 は無視', 'S-34': '空の retry は無視', 'S-35': '全角数字は無視',
  'S-41': 'U+0000 入りの id は無視(1 のまま)',
  'S-46': '「data 」は無視', 'S-47': '「Data」は無視',
};
// 直し(判定は同じ。観測の誤りを直す)
const FIX = {
  'F-40': ['動かした', 'パッケージ名の require は ERR_PACKAGE_PATH_NOT_EXPORTED、dist のファイルを直接 require すると Node 22.23.4 では使えた [三巡目で訂正: 前回は「require は不可」とだけ書いた]'],
};
const lines = readFileSync(file, 'utf8').split('\n');
let changed = 0;
const out = lines.map((l) => {
  const c = l.split('\t');
  if (U[c[0]]) { if (c[2] !== '動かした') { c[2] = '動かした'; } c[3] = `${U[c[0]]} [三巡目]`; changed++; return c.join('\t'); }
  if (FIX[c[0]]) { c[2] = FIX[c[0]][0]; c[3] = FIX[c[0]][1]; changed++; return c.join('\t'); }
  return l;
});
writeFileSync(file, out.join('\n'));
const rows = out.filter((x) => x.length).slice(1);
const m = {}; for (const r of rows) { const k = r.split('\t')[2]; m[k] = (m[k] ?? 0) + 1; }
const j = {}; for (const r of rows) { const k = r.split('\t')[1]; j[k] = (j[k] ?? 0) + 1; }
console.log('changed', changed, 'rows', rows.length, 'bad', rows.filter((r) => r.split('\t').length !== 7).length, m, j);
