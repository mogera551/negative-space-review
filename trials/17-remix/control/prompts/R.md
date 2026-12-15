# 依頼: Remix の文書と実装のレビュー

Web フレームワーク Remix 3.4.0 の、下の範囲の文書 8 本と、その実装について、レビューをして、問題を報告してください。文書の問題も、実装の問題も、報告の対象です。

## 何をするか

- 範囲の文書を読み、実装を読み、動かして、問題を探してください。範囲は、要求の扱い(Node の HTTP から Request を作り応答を返す、エラー、中止)、フォームの受け取り、マルチパートの解析とアップロードです。
- 見つけた問題は、確かめられるものは動かして確かめてください。
- 問題ごとに、下の「出力の形」で findings.md に 1 件ずつ書いてください。重さはあなたの判断で付けてください。

## 持ち時間

持ち時間は 60 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても 60 分たっていなければ、見落としがないかをもう一巡して探してください。60 分を大きく超えないようにしてください。終わったときの時刻も記録してください。

## 渡すもの

- 作業フォルダ: /home/user/arms17/R
- 範囲の文書 8 本: /home/user/arms17/R/spec/(要求の扱い、フォームと変更、エラーと中止の章、決定記録 011、node-fetch-server、multipart-parser、form-data-parser、form-data-middleware の README)
- Remix のほかの文書(参照して構いません): /home/user/arms17/R/alldocs/(docs の全章、全パッケージの README、decisions)
- 実装: /home/user/src17/remix-3.4.0(タグ remix@3.4.0、コミット 83d5fe3 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は packages/node-fetch-server、packages/multipart-parser、packages/form-data-parser、packages/form-data-middleware で、ルーターは packages/fetch-router です。テストは各パッケージの src の *.test.ts です。
- 動かす場所: /home/user/arms17/R/app に remix@3.4.0(npm)を入れた空のプロジェクト("type": "module")があります。`remix/node-fetch-server`、`remix/multipart-parser`、`remix/form-data-parser`、`remix/form-data-middleware`、`remix/fetch-router` などを import して、node で動かせます。本物の HTTP サーバーを立てて、curl や node の net で要求を送って構いません。

## 出力の形

/home/user/arms17/R/findings.md に、見つけた問題を 1 件ずつ、次の形で書いてください。冒頭に始めと終わりの時刻を書いてください。

```
### F-番号 題
- 場所: 文書のファイルと節、または実装のファイルと行
- 内容: 何が問題か
- 種類: バグ / 文書と実装の違い / 文書が決めていない / 文書どうしの矛盾 / その他 のどれか
- 重さ: 高 / 中 / 低
- 再現: 確かめたコードのパスと手順。確かめていなければ「未確認」
- 確かめたか: 動かした / 読んだだけ
```

確かめに使ったコードは /home/user/arms17/R/probes/ に残してください。脆弱性らしきもの(上限を超えた入力が通る、拒むはずの要求が通る、別の要求の値が混ざる、1 つの要求でプロセスが止まるか落ちる、無制限にメモリやディスクを使う など)が見つかったら、報告の冒頭に書いてください。

## 守ること(全担当共通)

- 作業してよい場所は、あなたの作業フォルダ(/home/user/arms17/R)と、そこで明示したパスだけです。
- 次の場所は開かないでください: /home/user/negative-space-review、/home/user/arms17 の中のあなた以外のフォルダ、/mnt/project-files、/home/user/src17/remix(git のリポジトリ。履歴と、まだ出ていない版を含みます)。メモリーのツール(memory_*)も使わないでください。ほかの人の作業の結果が入っています。
- git の履歴(git log、git show など)は見ないでください。
- ウェブ検索、ウェブの取得、GitHub の issue や PR の閲覧はしないでください。npm install は構いません。
- Remix のプロジェクトや外部に、issue、PR、コメント、報告を送らないでください。
- サブエージェントは使わないでください。
- node は /opt/node24dl/node-v24.24.0-linux-x64/bin/node(Node 24.24.0)を使ってください。remix@3 は Node 24.3 以上を求めます。`export PATH=/opt/node24dl/node-v24.24.0-linux-x64/bin:$PATH` としてから動かしてください。
- 日本語で書いてください。
- 終わったら、作業フォルダに出力を置き、最後のメッセージで、出力のファイル名、始めと終わりの時刻、開いたファイルの範囲を短く報告してください。
