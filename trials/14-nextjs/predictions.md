# 予想

仕様を開く前に書き、時刻とハッシュを残す。固定した後は書き換えない。

- 対象: Next.js(vercel/next.js、npm の next)v16.5.1、タグ v16.5.1 のコミット 22ab07987c4de8e903097dd651c3a8ee99816a2a(2026-12-07)。npm の latest は 16.5.1。16.6.0 は canary、16.5.0 の rc と preview は 16.5.1 より古いので、最新の安定版の 16.5.1 を対象にする。
- 仕様として読む文書: 同じタグの docs/01-app(文書は実装と同じリポジトリにあり、同じコミット)。次の 10 本、3,176 行。
  - 03-api-reference/01-directives/use-cache.mdx(799 行)
  - 03-api-reference/04-functions/cacheTag.mdx(229 行)
  - 03-api-reference/04-functions/revalidateTag.mdx(154 行)
  - 03-api-reference/04-functions/updateTag.mdx(161 行)
  - 03-api-reference/04-functions/revalidatePath.mdx(229 行)
  - 03-api-reference/04-functions/refresh.mdx(78 行)
  - 03-api-reference/01-directives/use-server.mdx(202 行)
  - 03-api-reference/04-functions/after.mdx(307 行)
  - 03-api-reference/03-file-conventions/proxy.mdx(817 行)
  - 03-api-reference/03-file-conventions/loading.mdx(200 行)
- 範囲を選んだ人: Claude。ユーザーは「Next.jsとかやってみる？」と書き、コーディネーターが、待ち、取り消し、重なりが出やすい部分(キャッシュと再検証、Server Actions、ストリーミングと Suspense、ミドルウェア)に絞るよう伝えた。案内(getting-started、guides)より端を書き込んでいそうな API リファレンスを選んだ。キャッシュ('use cache'、cacheTag)、再検証(revalidateTag、updateTag、revalidatePath、refresh)、Server Actions('use server')、応答の後の仕事(after)、ミドルウェア(Next 16 で proxy に改名)、ストリーミング(loading)である。cacheLife(612 行)は use-cache と重なるので外し、照合で「ほかの文書」として使う。ほかの文書(getting-started の caching、revalidating、mutating-data、error-handling、guides の streaming、server-actions、how-revalidation-works、migrating-to-cache-components、cacheLife、cacheComponents、redirect、unstable_rethrow ほか)は照合で「ほかの文書」として使う。Pages Router は範囲の外。
- 学習との関係: Next.js の App Router、Server Actions、middleware、unstable_cache、revalidateTag は Claude の学習の区切り(2026 年 6 月)より前から出回っている。'use cache'、cacheLife、cacheTag、updateTag、refresh、proxy への改名も、16.0 の頃の形なら学習に入っている可能性が高い。Claude はよく知られた issue と、2025 年の middleware の認可の迂回の脆弱性(x-middleware-subrequest)を覚えている。台帳の行はその記憶に引っ張られる恐れがある。16.5.1 と、その文書は学習の後のもの。これは弱点として記録に書く。
- ここまでに見たもの: npm の dist-tags、16.5.0、16.5.1、16.6.0-canary.19 の公開日、16.5.1 の peerDependencies。リポジトリのタグ v16.5.1 のコミット、docs/01-app のファイル名と行数の一覧(上の 10 本のほか、caching、revalidating、mutating-data、error-handling、streaming、server-actions、cacheLife、redirect など約 90 本の名前と行数)、ルートの package.json の packageManager、engines、test と build の scripts。既存の単体テスト(test-unit: test/unit、packages/next、packages/font)を裏で動かし始めたが、結果はまだ見ていない。文書の本文、実装、テスト、issue は開いていない。
- 書いた時刻: 2026-12-15 16:55 JST

## 予想

| 番号 | 予想 | 単位 | 外れたときの読み方 |
|---|---|---|---|
| P1 | 既存の単体テスト(test-unit)は、環境による失敗を除いてすべて通る | テスト | 環境以外で落ちるなら、リリースのタグに作業途中の所がある |
| P2 | 黙っている行は 65% 以上 85% 以下 | 固定した行 | 85% を超えれば、API リファレンスも使い方の例が中心で端を書かない。65% 未満なら、リファレンスが端まで書き込んでいる |
| P3 | 当たりは 6% 以上 16% 以下 | 固定した行 | 16% を超えれば、新しい API(use cache、updateTag、refresh)の端を実装も決めていない。6% 未満なら、Vue と同じく黙っている所の大半を実装が決めている |
| P4 | 待ち、相手側、コールバックの 3 つの出どころを合わせた当たりの割合は、自由より高い | 行 | 低ければ、非同期の扱いが丁寧で、穴は明示の条件の裏返しに残る |
| P5 | 高は 0〜1 項目、中は 3〜8 項目 | 項目 | 高が 2 以上なら、キャッシュに利用者ごとの値が混ざるか、proxy の守りが迂回される所が複数ある |
| P6 | 根拠ありの行のうち、文書と違う行は 10% 以下 | 行 | 10% を超えれば、文書が 16.x の変更に追いついていない |
| P7 | 黙っている行のうち、5 割以上は「実装だけ」になる | 行 | 下回れば、実装も決めていない所が多いか、ほかの文書が多くを決めている |
| P8 | 中以上の項目のうち少なくとも 1 つは、'use cache' の鍵と中身(引数の扱い、入れ子、例外や拒否の後に残るもの、cacheLife の掛け合わせ)から出る | 項目 | 出なければ、キャッシュの境界は固い |
| P9 | 中以上の項目のうち少なくとも 1 つは、再検証(revalidateTag、updateTag、revalidatePath、refresh)と Server Action の重なりや順番から出る | 項目 | 出なければ、再検証の順番は固い |
| P10 | 開発(next dev)と本番(next build と next start)でふるまいの違う行が 3 行以上ある(警告とエラー画面の有無以外で) | 行 | 2 行以下なら、開発と本番はキャッシュも含めて揃っている |
| P11 | 中以上の項目のうち少なくとも 1 つは、数値の端(cacheLife や revalidate の 0、負、Infinity、2^31 秒や ms 以上、小数)から出る | 項目 | 出なければ、数値を検査しているか、そのまま setTimeout に渡していない |
| P12 | 否定形の言い切りの当たりの割合は 10% 以上 | 行 | 下回れば、文書の「〜しない」「〜だけ」は実装で守られている |

## 判定の線引きと重さの基準

- 当たりに数える判定: 食い違い、文書内の食い違い、未決。
- 書式の書き間違いが黙って通る行(オプションの名前の誤り、型の違う値、matcher の書き間違い): 広い側に倒れる(別の利用者や別のパスに効く、キャッシュが共有される)、止まる(要求が返らない、例外でビルドや応答が止まる)、資源を使い続ける(キャッシュや仕事が残り続ける)、のどれかなら未決か食い違い。どれにも倒れず、ただ無視されるなら検査なし。
- 型の誤り(関数でないものを渡すなど)で、すぐ例外か、ビルドのエラーか、開発の警告になり気づける行は、実装だけにする(試行 13 の後付けの線引きを、ここでは前もって決める)。
- 高: 別の利用者や別の要求の値が混ざる(キャッシュに cookies や認可の結果が入り、ほかの利用者に返る)。proxy の守り(認可、書き換え)が迂回される。利用者の値がスクリプトとして実行される。サーバー全体が止まる。
- 中: 出口がない(待ちが終わらない、再試行や再検証が止まらない)。after などの仕事が黙って消える。文書どおりに書くと動かない。黙って古い値や違う値を見せる(再検証の後も古い、別のパスの値)。例外が黙って消える。
- 低: 高にも中にも当たらないもの。
- 高に当たるものや、脆弱性らしきものが出たら、公開の場に書かず、リポジトリの持ち主に相談する。
- 動かす行の選び方: 未決と食い違いの候補はすべて動かす。根拠ありの行は、出どころごとに少なくとも 2 行を選んで動かす。動かせない行(配備先の環境に依るもの、Vercel だけのもの)は読んだだけか見ていないと書く。
- 環境: 手元の Linux、Node 22。npm の next@16.5.1(と react、react-dom の対応する版)で小さなアプリを作り、next build と next start(本番)、next dev(開発)で動かす。要求は Node の fetch で送り、クライアント側の行は Chromium(Playwright)で動かす。
