# 依頼: Astro のレビュー

Astro(npm の astro)7.5.1 の次の機能について、レビューをして、問題を報告してください。

- 画面遷移(View Transitions、ClientRouter、astro:transitions/client の navigate、遷移のイベント)
- 先読み(prefetch)
- サーバーの島(server islands、server:defer)
- セッション(sessions)

## 渡すもの

- 作業フォルダ: /home/user/arms/R
- 公式の文書(上の機能の文書 5 本): /home/user/arms/R/spec/
- 実装: /home/user/src/astro(タグ astro@7.5.1、コミット cba07cc。読み取りだけにしてください。中身を書き換えないでください)。packages/astro/src が本体です。テストは packages/astro/test にあります。
- 動かす場所: /home/user/arms/R/app に、astro@7.5.1 と @astrojs/node@11.2.0 を入れた空のアプリがあります(npx astro dev / npx astro build)。Chromium と Playwright が入っています(node から require('playwright') で使え、chromium.launch() は引数なしで動きます)。
- 文書と実装のほかは自由に使ってください。コードを書いて動かして構いません。

## 出力

/home/user/arms/R/findings.md に、見つけた問題を 1 件ずつ、次の形で書いてください。

```
### F-番号 題
- 場所: 文書のファイルと節、または実装のファイルと行
- 内容: 何が問題か
- 種類: バグ / 文書と実装の違い / 文書が決めていない / 文書どうしの矛盾 / その他 のどれか
- 重さ: 高 / 中 / 低(あなたの判断)
- 再現: 確かめたコードのパスと手順。確かめていなければ「未確認」
- 確かめたか: 動かした / 読んだだけ
```

確かめに使ったコードは /home/user/arms/R/probes/ に残してください。
