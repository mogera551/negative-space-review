# 依頼: Jotai の文書と実装のレビュー

状態管理のライブラリ Jotai 3.1.0 の、下の範囲の文書 11 本と、その実装について、レビューをして、問題を報告してください。文書の問題も、実装の問題も、報告の対象です。

## 何をするか

- 範囲の文書を読み、実装を読み、動かして、問題を探してください。範囲は、atom と store、React の外での store の使い方、非同期の atom、utilities の async(unwrap、atomWithObservable)、storage(atomWithStorage、createJSONStorage)、family(jotai-family の atomFamily)、select(selectAtom)、split(splitAtom)、lazy(atomWithLazy)、resettable(atomWithReset、atomWithDefault、atomWithRefresh、RESET)です。
- 見つけた問題は、確かめられるものは動かして確かめてください。
- 問題ごとに、下の「出力の形」で指摘を 1 件ずつ書いてください。重さはあなたの判断で付けてください。
- 見た観点と、問題がなかった所も書いてください。観点はあなたが自分で選んでください。

最後の報告に載せる出力は、次の 2 つです。
- 指摘(findings)。
- 観点の記録: 見た観点ごとに、次の形で書いてください。見たが問題が見つからなかった観点も書いてください。

```
### V-番号 観点の名前
- 見た所: 文書のファイルと節、実装のファイル
- 動かしたこと: 動かしたことの要点(なければ「なし」)
- 問題がなかった所: 見て、問題がないとしたもの(何を確かめたか)
- 出た指摘: F-番号(なければ「なし」)
```

## 持ち時間

持ち時間は 60 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても 60 分たっていなければ、見落としがないかをもう一巡して探してください。sleep などで時間を埋めないでください。60 分を大きく超えないようにしてください。終わったときの時刻も記録してください(出力を書き出す直前と、報告の最後)。

## 渡すもの

- 作業フォルダ: /home/user/arms20/R
- 範囲の文書 11 本: /home/user/arms20/R/spec/(Jotai 3.1.0 の公式文書のうち、core の atom と store、guides の using-store-outside-react と async、utilities の async、storage、family、select、split、lazy、resettable)
- Jotai のほかの文書(参照して構いません): /home/user/arms20/R/alldocs/(docs の全ページと README.md)
- 実装: /home/user/src20/jotai-v3.1.0(タグ v3.1.0、コミット cee5763 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は src/vanilla/(atom.ts、store.ts、internals.ts、utils/)です。React の hooks は src/react/ です。テストは tests/ です。atomFamily は v3 で別のパッケージ jotai-family 1.1.0 に移っており、その実装(ビルド済みの JS と README)は /home/user/arms20/R/app/node_modules/jotai-family/ にあります。
- 動かす場所: /home/user/arms20/R/app に、jotai@3.1.0、jotai-family@1.1.0、react と react-dom 19.3.1、jsdom、rxjs、zod、fast-deep-equal を入れた空のプロジェクト("type": "module")があります。`cd /home/user/arms20/R/app && node --input-type=module -e '...'` で、`import { atom, createStore } from 'jotai/vanilla'`、`import { ... } from 'jotai/vanilla/utils'`、`import { atomFamily } from 'jotai-family'` として動かせます。Node は 22.23.5 です。localStorage や storage イベントが要るときは、jsdom の window を使うか、最小限の偽物を同じスクリプトの中で作ってください。hooks を動かすときは、jsdom で document を用意し、`globalThis.IS_REACT_ACT_ENVIRONMENT = true` にして、react-dom/client の createRoot と React の act を使ってください(例: `const {JSDOM}=await import('jsdom'); const dom=new JSDOM('<div id=r></div>'); globalThis.window=dom.window; globalThis.document=dom.window.document; ...`)。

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

脆弱性らしきもの(1 つの入力でプロセスやページが止まるか落ちる、無制限にメモリを使う、別の atom や別の store の値が混ざる、拒むはずの値が通って別の物を書き換える など)が見つかったら、報告の冒頭に書いてください。

## 守ること(全担当共通)

- 読んでよい場所は、あなたの作業フォルダ(/home/user/arms20/R)と、上で明示したパスだけです。
- 次の場所は開かないでください: /home/user/negative-space-review、/home/user/arms20 の中のあなた以外のフォルダ、/mnt/project-files、/home/user/src20/jotai-git(git のリポジトリ。履歴を含みます)、/home/user/src20/jotai-test、/home/user/tools20、/root/.claude。メモリーのツール(memory_*)も使わないでください。ほかの人の作業の結果が入っています。
- git の履歴(git log、git show など)は見ないでください。
- ウェブ検索、ウェブの取得、GitHub の issue や PR の閲覧はしないでください。
- Jotai のプロジェクトや外部に、issue、PR、コメント、報告を送らないでください。
- サブエージェントは使わないでください。
- あなたはファイルを作れません。コードを動かすときは `node --input-type=module -e '...'` を使ってください。HTTP サーバーが要るときは、同じスクリプトの中で node:http のサーバーを立ててください。
- 日本語で書いてください。
- 出力はすべて、最後の報告(あなたの最後のメッセージ)に載せてください。Claude がそれをそのままファイルに写します。途中で切れないよう、最後の報告に全部を入れてください。
- 最後の報告の末尾に、次の 2 つを書いてください。(1) 開いたファイルの範囲。(2) 作業を始めたときのあなたの文脈(システムプロンプトや起動時に読み込まれた文書など、この依頼文の外)に、手法やレビューのやり方を説明する文書が入っていたか。入っていたなら、その場所と最初の見出し。
