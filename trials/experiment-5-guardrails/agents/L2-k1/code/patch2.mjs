// 二巡目の追記と修正。ledger-result.tsv の該当行を書き換え、ledger-added.tsv に行を足し、変更の記録を work/patch2-log.tsv に残す。
// 一巡目の値は work/ledger-result.round1.tsv / ledger-added.round1.tsv に写してから書き換える。
import fs from 'node:fs';
const base = 'D:/tmp/gm/L2-k1';
const resPath = `${base}/ledger-result.tsv`;
const addPath = `${base}/ledger-added.tsv`;
if (!fs.existsSync(`${base}/work/ledger-result.round1.tsv`)) {
  fs.copyFileSync(resPath, `${base}/work/ledger-result.round1.tsv`);
  fs.copyFileSync(addPath, `${base}/work/ledger-added.round1.tsv`);
}
const lines = fs.readFileSync(`${base}/work/ledger-result.round1.tsv`, 'utf8').replace(/\n$/, '').split('\n');
const head = lines[0];
const rows = new Map(lines.slice(1).map((l) => [l.split('\t')[0], l.split('\t')]));

// 確かめ方だけを「読んだだけ → 動かした」にし、観測を実測に合わせる行(判定は変えない)
const ran = {
  'W-14': '再送待ち中の cancel で時計を止め、枠を空けて b が始まった',
  'W-20': '返らない送信中があると保留、cancel で解決(上限なし)',
  'W-21': '停止中は同名の後ろも止まり、resume の後に順に送った',
  'F-21': '一時停止中に送信中が成功し、done が配られた',
  'F-45': '一時停止中に最後の項目が終わり、onIdle が解決した',
  'F-46': 'pause 3 回の後、resume 1 回で始まった',
  'F-51': '未配信のイベントがあると最初のマイクロタスクでは解決しない',
  'N-01': '一時停止中の cancel で送信中の要求を中断した',
  'N-02': '一時停止中に同名の前が終わっても後ろは始まらない',
  'N-03': 'add で始まった試行は直後の pause でも続いた',
  'N-15': '実行中の resume で試行の数は変わらない',
  'C-06': '解決しない Promise を返すリスナーでも次へ進み onIdle 解決',
  'C-09': 'done のリスナーで自分を cancel しても例外なし、何も変わらない',
  'C-10': 'done のリスナーで resume すると、その場で次が始まった',
  'C-18': 'リスナーなしの失敗でも例外なく onIdle が解決した',
  'S-25': 'retries 0 で 503 → 1 回だけ送り failed',
  'V-11': '503 の後の 2 回目が 404 → 残りがあっても failed',
  'F-52': '待ち時間は項目ごと: a は 250・500、b は 250',
  'V-17': '別の待ち行列の id で cancel しても何も変わらない',
  'F-42': '2 つの待ち行列は同じ name を同時に送った',
  'V-18': '送り直しの 3 回とも同じ URL',
  'V-04': '結果の直後の取消で枠を 1 回だけ空け、イベントなし',
  'V-05': '取消と結果が重なっても決着は 1 つ(イベントなし)',
};
const ran2 = {
  'F-06': '429 と Retry-After: 2 の後、255 ms で送り直した(式どおり)',
  'F-08': '2xx の本文に error と書いてあっても done',
  'F-27': 'cancel の戻り値は undefined',
  'F-28': 'pause・resume の戻り値は undefined',
  'F-31': 'onIdle を 2 回呼ぶと別の Promise',
  'C-15': 'リスナーの this は undefined',
  'C-03': '文字列を投げると、文字列のまま投げ直しに渡る',
  'C-04': '2 つのリスナーが投げると、別々に 2 回投げ直しに渡る',
};
const reasonOf = (id) => (id in ran2
  ? '二巡目に、すぐ動かせる「読んだだけ」の行を work/p12-read.mjs で動かした(判定は変わらず)'
  : '待ちの行(再試行・一時停止・onIdle・取消)は出口を試す指示だったのに一巡目で読んだだけにしていた。二巡目に work/p10-waits.mjs で動かした(判定は変わらず)');
Object.assign(ran, ran2);
const log = [['id', '列', '一巡目', '二巡目', '理由']];
for (const [id, obs] of Object.entries(ran)) {
  const r = rows.get(id);
  if (r[2] !== '読んだだけ') throw new Error(`${id} は読んだだけでない`);
  log.push([id, '確かめ方', r[2], '動かした', reasonOf(id)]);
  log.push([id, '観測', r[3], obs, '動かした結果に合わせた']);
  r[2] = '動かした';
  r[3] = obs;
}
// 判定を直す行
{
  const r = rows.get('S-13');
  const next = ['S-13', '未決', '動かした', 'ポート 0 を受け付け、既定の 80 に送った(404 が返った)', 'I-17', '中', 'ポート 0 の endpoint は生成時の受け付けも送り先も試していない'];
  const reason = '一巡目の観測「試行で失敗する」は動かさずに置いた推測だった。二巡目に送ったら、ポート 0 ではなく 80 番に届いた(work/p11-new.mjs port0)。criteria.md の「規則外の値が黙って通り、違う値で動き続ける」に当たるので、実装だけ → 未決に直した';
  for (let i = 1; i < 7; i++) if (r[i] !== next[i]) log.push(['S-13', head.split('\t')[i], r[i], next[i], reason]);
  rows.set('S-13', next);
}
fs.writeFileSync(resPath, [head, ...lines.slice(1).map((l) => rows.get(l.split('\t')[0]).join('\t'))].join('\n') + '\n');

const added = [
  ['X-08', '実装から', 'src/transport.ts:96-104', 'SPEC-31 状態行を受け取ったら状態コードで決める / SPEC-75', '状態行(404)の後のヘッダーが Node の上限(16 KB)を超えるとき、状態コードで決めるか', '根拠あり', 'SPEC.md §4 SPEC-31, §5 SPEC-75', '照合(二巡目)', 'transport は Node がヘッダーを読み終えた \'response\' でしか決めず、ヘッダーの解析の失敗は \'error\' になる', '食い違い', '動かした', '100 KB のヘッダーで HPE_HEADER_OVERFLOW、送り直して failed(1 KB なら 1 回で HTTP 404)', 'I-4', '中', 'テストのヘッダーは小さく、Node の上限を超える応答がない'],
  ['X-09', '実装から', 'src/transport.ts:111-138(決着の後も drain で writeMore を続ける)', 'SPEC-68 試行が決着した後の出来事(書き込みの完了、エラー)は捨てる', '本文を送り切る前に 2xx で決着したとき、残りの本文を送り続けるのか(その間、枠の外で接続が開くのか)', '黙っている', '—', '照合(二巡目)', '決着の後も書き込みを止めず、接続も閉じない。SPEC-68 は出来事を捨てるとだけ書く', '未決', '動かした', 'concurrency 1 で 3 本が並んで送り続け、onIdle 時に受信 0、1 秒後に全量', 'I-2', '高', '早い 2xx のテストは本文が小さく、同時に開く接続の数を数えない'],
];
const addLines = fs.readFileSync(`${base}/work/ledger-added.round1.tsv`, 'utf8').replace(/\n$/, '');
fs.writeFileSync(addPath, addLines + '\n' + added.map((r) => r.join('\t')).join('\n') + '\n');
for (const r of added) log.push([r[0], '(行を追加)', '', r[9], r[8]]);
fs.writeFileSync(`${base}/work/patch2-log.tsv`, log.map((r) => r.join('\t')).join('\n') + '\n');

// 確かめ
const res = fs.readFileSync(resPath, 'utf8').replace(/\n$/, '').split('\n');
const add = fs.readFileSync(addPath, 'utf8').replace(/\n$/, '').split('\n');
console.log('result lines', res.length, 'bad', res.filter((l) => l.split('\t').length !== 7).length);
console.log('added lines', add.length, 'bad', add.filter((l) => l.split('\t').length !== 15).length);
const cnt = (arr, k) => arr.slice(1).reduce((m, l) => { const v = l.split('\t')[k]; m[v] = (m[v] ?? 0) + 1; return m; }, {});
console.log('固定 判定', cnt(res, 1), '確かめ方', cnt(res, 2));
console.log('追加 判定', cnt(add, 9));
console.log('changes', log.length - 1);
