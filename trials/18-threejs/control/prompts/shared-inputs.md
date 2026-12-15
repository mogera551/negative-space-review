## 持ち時間

持ち時間は __MIN__ 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても __MIN__ 分たっていなければ、見落としがないかをもう一巡して探してください。__MIN__ 分を大きく超えないようにしてください。終わったときの時刻も記録してください。

## 渡すもの

- 作業フォルダ: /home/user/arms18/__ARM__
- 範囲の文書 11 本: /home/user/arms18/__ARM__/spec/(API リファレンスの Loader、LoadingManager、FileLoader、Cache、AnimationMixer、AnimationAction、AnimationClip、PropertyBinding、KeyframeTrack、EventDispatcher の 10 ページと、マニュアルの「Animation System」。リファレンスは実装の JSDoc から生成されたものです)
- Three.js のほかの文書(参照して構いません): /home/user/arms18/__ARM__/alldocs/(api/ に全クラスのリファレンス、manual/ にマニュアルの全ページのテキスト、llms.txt)
- 実装: /home/user/src18/three-r187(タグ r187、コミット 7e89746 を書き出したもの。git の履歴はありません。読み取りだけにしてください)。範囲の中心は src/loaders/(Loader.js、LoadingManager.js、FileLoader.js、Cache.js)、src/animation/、src/core/EventDispatcher.js です。テストは test/unit/src/ の *.tests.js です。
- 動かす場所: /home/user/arms18/__ARM__/app に three@0.187.0(npm。中身はタグ r187 と同じ)を入れた空のプロジェクト("type": "module")があります。`cd /home/user/arms18/__ARM__/app && node --input-type=module -e '...'` で、`import * as THREE from 'three'` として動かせます。Node は 22.23.5 で、fetch、Request、AbortController、AbortSignal.any があります。描画(WebGL、WebGPU)とブラウザーの API(画像、音声、DOM)は範囲の外で、動かせません。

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
