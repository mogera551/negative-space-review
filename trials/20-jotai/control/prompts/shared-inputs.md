## 持ち時間

持ち時間は __MIN__ 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても __MIN__ 分たっていなければ、見落としがないかをもう一巡して探してください。sleep などで時間を埋めないでください。__MIN__ 分を大きく超えないようにしてください。終わったときの時刻も記録してください(出力を書き出す直前と、報告の最後)。

## 渡すもの

- 作業フォルダ: /home/user/arms20/__ARM__
- 範囲の文書 11 本: /home/user/arms20/__ARM__/spec/(Jotai 3.1.0 の公式文書のうち、core の atom と store、guides の using-store-outside-react と async、utilities の async、storage、family、select、split、lazy、resettable)
- Jotai のほかの文書(参照して構いません): /home/user/arms20/__ARM__/alldocs/(docs の全ページと README.md)
- 実装: /home/user/src20/jotai-v3.1.0(タグ v3.1.0、コミット cee5763 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は src/vanilla/(atom.ts、store.ts、internals.ts、utils/)です。React の hooks は src/react/ です。テストは tests/ です。atomFamily は v3 で別のパッケージ jotai-family 1.1.0 に移っており、その実装(ビルド済みの JS と README)は /home/user/arms20/__ARM__/app/node_modules/jotai-family/ にあります。
- 動かす場所: /home/user/arms20/__ARM__/app に、jotai@3.1.0、jotai-family@1.1.0、react と react-dom 19.3.1、jsdom、rxjs、zod、fast-deep-equal を入れた空のプロジェクト("type": "module")があります。`cd /home/user/arms20/__ARM__/app && node --input-type=module -e '...'` で、`import { atom, createStore } from 'jotai/vanilla'`、`import { ... } from 'jotai/vanilla/utils'`、`import { atomFamily } from 'jotai-family'` として動かせます。Node は 22.23.5 です。localStorage や storage イベントが要るときは、jsdom の window を使うか、最小限の偽物を同じスクリプトの中で作ってください。hooks を動かすときは、jsdom で document を用意し、`globalThis.IS_REACT_ACT_ENVIRONMENT = true` にして、react-dom/client の createRoot と React の act を使ってください(例: `const {JSDOM}=await import('jsdom'); const dom=new JSDOM('<div id=r></div>'); globalThis.window=dom.window; globalThis.document=dom.window.document; ...`)。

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
