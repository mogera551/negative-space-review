# 依頼: Three.js の文書と実装のレビュー

3D ライブラリ Three.js r187 の、下の範囲の文書 11 本と、その実装について、レビューをして、問題を報告してください。文書の問題も、実装の問題も、報告の対象です。

## 何をするか

- 範囲の文書を読み、実装を読み、動かして、問題を探してください。範囲は、読み込み(Loader、LoadingManager、FileLoader、Cache)、アニメーション(AnimationMixer、AnimationAction、AnimationClip、PropertyBinding、KeyframeTrack)、EventDispatcher です。
- 見つけた問題は、確かめられるものは動かして確かめてください。
- 問題ごとに、下の「出力の形」で指摘を 1 件ずつ書いてください。重さはあなたの判断で付けてください。

最後の報告に載せる出力は、指摘(findings)です。

## 持ち時間

持ち時間は 60 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても 60 分たっていなければ、見落としがないかをもう一巡して探してください。60 分を大きく超えないようにしてください。終わったときの時刻も記録してください。

## 渡すもの

- 作業フォルダ: /home/user/arms18/R
- 範囲の文書 11 本: /home/user/arms18/R/spec/(API リファレンスの Loader、LoadingManager、FileLoader、Cache、AnimationMixer、AnimationAction、AnimationClip、PropertyBinding、KeyframeTrack、EventDispatcher の 10 ページと、マニュアルの「Animation System」。リファレンスは実装の JSDoc から生成されたものです)
- Three.js のほかの文書(参照して構いません): /home/user/arms18/R/alldocs/(api/ に全クラスのリファレンス、manual/ にマニュアルの全ページのテキスト、llms.txt)
- 実装: /home/user/src18/three-r187(タグ r187、コミット 7e89746 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は src/loaders/(Loader.js、LoadingManager.js、FileLoader.js、Cache.js)、src/animation/、src/core/EventDispatcher.js です。テストは test/unit/src/ の *.tests.js です。
- 動かす場所: /home/user/arms18/R/app に three@0.187.0(npm。中身はタグ r187 と同じ)を入れた空のプロジェクト("type": "module")があります。`cd /home/user/arms18/R/app && node --input-type=module -e '...'` で、`import * as THREE from 'three'` として動かせます。Node は 22.23.5 で、fetch、Request、AbortController、AbortSignal.any があります。描画(WebGL、WebGPU)とブラウザーの API(画像、音声、DOM)は範囲の外で、動かせません。

## 出力の形

指摘は、見つけた問題を 1 件ずつ、次の形で書いてください。冒頭に始めと終わりの時刻を書いてください。

```
### F-番号 題
- 場所: 文書のファイルと節、または実装のファイルと行
- 内容: 何が問題か
- 種類: バグ / 文書と実装の違い / 文書が決めていない / 文書どうしの矛盾 / その他 のどれか
- 重さ: 高 / 中 / 低
- 再現: 確かめたコード(node -e で動かしたもの。長ければ要点だけでよい)と、得た出力。確かめていなければ「未確認」
- 確かめたか: 動かした / 読んだだけ
```

脆弱性らしきもの(1 つの入力でプロセスが止まるか落ちる、無制限にメモリを使う、別のオブジェクトや別の読み込みの値が混ざる、拒むはずの値が通って別の物を書き換える など)が見つかったら、報告の冒頭に書いてください。

## 守ること(全担当共通)

- 読んでよい場所は、あなたの作業フォルダ(/home/user/arms18/R)と、上で明示したパスだけです。
- 次の場所は開かないでください: /home/user/negative-space-review、/home/user/arms18 の中のあなた以外のフォルダ、/mnt/project-files、/home/user/src18/three-r187-git(git のリポジトリ。履歴を含みます)、/home/user/tools18。メモリーのツール(memory_*)も使わないでください。ほかの人の作業の結果が入っています。
- git の履歴(git log、git show など)は見ないでください。
- ウェブ検索、ウェブの取得、GitHub の issue や PR の閲覧はしないでください。
- Three.js のプロジェクトや外部に、issue、PR、コメント、報告を送らないでください。
- サブエージェントは使わないでください。
- あなたはファイルを作れません。コードを動かすときは `node -e '...'`(または `node --input-type=module -e '...'`)を使ってください。three は `cd /home/user/arms18/R/app` の中で `import('three')` か `import * as THREE from 'three'` で読み込めます。HTTP サーバーが要るときは、同じ node -e のスクリプトの中で node:http のサーバーを立て、同じスクリプトから要求を送ってください。
- 日本語で書いてください。
- 出力はすべて、最後の報告(あなたの最後のメッセージ)に載せてください。Claude がそれをそのままファイルに写します。途中で切れないよう、最後の報告に全部を入れてください。
- 最後の報告の末尾に、次の 2 つを書いてください。(1) 開いたファイルの範囲。(2) 作業を始めたときのあなたの文脈(システムプロンプトや起動時に読み込まれた文書など、この依頼文の外)に、手法やレビューのやり方を説明する文書が入っていたか。入っていたなら、その場所と最初の見出し。
