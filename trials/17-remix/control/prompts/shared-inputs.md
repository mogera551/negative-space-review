## 持ち時間

持ち時間は __MIN__ 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても __MIN__ 分たっていなければ、見落としがないかをもう一巡して探してください。__MIN__ 分を大きく超えないようにしてください。終わったときの時刻も記録してください。

## 渡すもの

- 作業フォルダ: /home/user/arms17/__ARM__
- 範囲の文書 8 本: /home/user/arms17/__ARM__/spec/(要求の扱い、フォームと変更、エラーと中止の章、決定記録 011、node-fetch-server、multipart-parser、form-data-parser、form-data-middleware の README)
- Remix のほかの文書(参照して構いません): /home/user/arms17/__ARM__/alldocs/(docs の全章、全パッケージの README、decisions)
- 実装: /home/user/src17/remix-3.4.0(タグ remix@3.4.0、コミット 83d5fe3 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は packages/node-fetch-server、packages/multipart-parser、packages/form-data-parser、packages/form-data-middleware で、ルーターは packages/fetch-router です。テストは各パッケージの src の *.test.ts です。
- 動かす場所: /home/user/arms17/__ARM__/app に remix@3.4.0(npm)を入れた空のプロジェクト("type": "module")があります。`remix/node-fetch-server`、`remix/multipart-parser`、`remix/form-data-parser`、`remix/form-data-middleware`、`remix/fetch-router` などを import して、node で動かせます。本物の HTTP サーバーを立てて、curl や node の net で要求を送って構いません。

## 出力の形

/home/user/arms17/__ARM__/findings.md に、見つけた問題を 1 件ずつ、次の形で書いてください。冒頭に始めと終わりの時刻を書いてください。

```
### F-番号 題
- 場所: 文書のファイルと節、または実装のファイルと行
- 内容: 何が問題か
- 種類: バグ / 文書と実装の違い / 文書が決めていない / 文書どうしの矛盾 / その他 のどれか
- 重さ: 高 / 中 / 低
- 再現: 確かめたコードのパスと手順。確かめていなければ「未確認」
- 確かめたか: 動かした / 読んだだけ
```

確かめに使ったコードは /home/user/arms17/__ARM__/probes/ に残してください。脆弱性らしきもの(上限を超えた入力が通る、拒むはずの要求が通る、別の要求の値が混ざる、1 つの要求でプロセスが止まるか落ちる、無制限にメモリやディスクを使う など)が見つかったら、報告の冒頭に書いてください。
