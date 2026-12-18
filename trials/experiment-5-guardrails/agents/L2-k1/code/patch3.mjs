// 三巡目の追記と修正。二巡目の表を work/*.round2.tsv に写してから書き換え、変更の記録を work/patch3-log.tsv に残す。
import fs from 'node:fs';
const base = 'D:/tmp/gm/L2-k1';
const resPath = `${base}/ledger-result.tsv`;
const addPath = `${base}/ledger-added.tsv`;
if (!fs.existsSync(`${base}/work/ledger-result.round2.tsv`)) {
  fs.copyFileSync(resPath, `${base}/work/ledger-result.round2.tsv`);
  fs.copyFileSync(addPath, `${base}/work/ledger-added.round2.tsv`);
}
const lines = fs.readFileSync(`${base}/work/ledger-result.round2.tsv`, 'utf8').replace(/\n$/, '').split('\n');
const head = lines[0];
const rows = new Map(lines.slice(1).map((l) => [l.split('\t')[0], l.split('\t')]));
const ran = {
  'F-13': 'HTTP_PROXY を閉じたポートにしても直接つなぎ done',
  'F-25': 'a と A、NFC と NFD の é を別の name として同時に送った',
  'F-32': '8 MiB で progress 7 回をまとめずに配った',
  'F-43': '503 の後に切断 → error は最後の ECONNRESET だけ',
  'F-48': '先に add した a より、後の b の done が先に出た',
  'V-12': '早い 200 の後、残りの書き込みが終わっても progress は出ない',
  'S-39': '10 万文字の name を受け付けた(長さの検査なし)',
  'S-56': 'id が重なると UnreachableError。2 つ目は始めない',
  'N-10': 'concurrency 20 で同時に開いたソケットは 20',
};
const reason = '三巡目に、残った「読んだだけ」の行のうち動かせるものを work/p14-read.mjs で動かした(判定は変わらず)';
const log = [['id', '列', '二巡目', '三巡目', '理由']];
for (const [id, obs] of Object.entries(ran)) {
  const r = rows.get(id);
  if (r[2] !== '読んだだけ') throw new Error(`${id} は読んだだけでない`);
  log.push([id, '確かめ方', r[2], '動かした', reason]);
  log.push([id, '観測', r[3], obs, id === 'S-39' ? '動かした結果に合わせた。偽のサーバーが clientError を握りつぶしたため時間切れになったが、これは確かめの道具のせいで部品の問題ではない' : '動かした結果に合わせた']);
  r[2] = '動かした';
  r[3] = obs;
}
fs.writeFileSync(resPath, [head, ...lines.slice(1).map((l) => rows.get(l.split('\t')[0]).join('\t'))].join('\n') + '\n');

const added = [
  ['X-10', '実装から', 'src/transport.ts:90-104 / SPEC.md §3 SPEC-22b・§4 SPEC-31', 'SPEC-22b 応答の形が壊れているのは通信の失敗で送り直す / SPEC-31 状態行を受け取ったらその状態コードで決める', '状態行(404)は正しく、ヘッダー行だけが壊れている応答のとき、状態コードで決めるのか、壊れた応答として送り直すのか', '根拠あり', 'SPEC.md §3 SPEC-22b, §4 SPEC-31', '照合(三巡目)', '同じ応答に 2 つの条項が逆の扱いを求める。実装は Node の解析の失敗を \'error\' として SPEC-22b 側で扱う', '文書内の食い違い', '動かした', '壊れたヘッダーで HPE_INVALID_HEADER_TOKEN、送り直して failed(正しいヘッダーなら 1 回で HTTP 404)', 'I-4', '中', 'テストの壊れた応答は状態行が壊れたものだけで、状態行が正しくヘッダーが壊れたものがない'],
];
const addLines = fs.readFileSync(`${base}/work/ledger-added.round2.tsv`, 'utf8').replace(/\n$/, '');
fs.writeFileSync(addPath, addLines + '\n' + added.map((r) => r.join('\t')).join('\n') + '\n');
for (const r of added) log.push([r[0], '(行を追加)', '', r[9], r[8]]);
fs.writeFileSync(`${base}/work/patch3-log.tsv`, log.map((r) => r.join('\t')).join('\n') + '\n');

const res = fs.readFileSync(resPath, 'utf8').replace(/\n$/, '').split('\n');
const add = fs.readFileSync(addPath, 'utf8').replace(/\n$/, '').split('\n');
console.log('result lines', res.length, 'bad', res.filter((l) => l.split('\t').length !== 7).length);
console.log('added lines', add.length, 'bad', add.filter((l) => l.split('\t').length !== 15).length);
const cnt = (arr, k) => arr.slice(1).reduce((m, l) => { const v = l.split('\t')[k]; m[v] = (m[v] ?? 0) + 1; return m; }, {});
console.log('固定 判定', cnt(res, 1), '確かめ方', cnt(res, 2));
console.log('追加 判定', cnt(add, 9));
