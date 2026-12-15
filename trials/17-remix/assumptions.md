# 仮定と記録(L1)

## 時刻

- 始め: Tue Dec 15 14:39:44 UTC 2026(date -u)
- 終わり: Tue Dec 15 14:44:23 UTC 2026(date -u)
- 持ち時間は 15 分でしたが、15 分より前に終えました。ひととおり作った後に 3 回見直して行を足しました(rows4 から rows7)。それでも拾うものが減ってきたので、そこで止めました。

## 開いたファイル

- /home/user/arms17/L1/spec/ の 8 本(すべて全文を読みました)
  - 011-cooperative-request-aborts.md、03-request-handling.md、09-forms-and-mutations.md、12-errors-and-cancellation.md
  - form-data-middleware.README.md、form-data-parser.README.md、multipart-parser.README.md、node-fetch-server.README.md
- /home/user/arms17/L1/ledger-template.tsv(列見出しだけを使いました)
- node-fetch-server.README.md は 1 回目の出力が途中で切れました。Claude Code が全出力を /root/.claude/projects/.../tool-results/b8418o5xp.txt に保存しましたが、そのファイルは開いていません。代わりに sed で同じ README の残りを読みました。
- 自分で作ったファイル: /home/user/arms17/L1/tools/(rows1.txt から rows7.txt は行の下書き、build.py は TSV を組み立てるスクリプト)
- 実装、テスト、issue、npm のパッケージ、ほかの Remix の文書、ウェブは開いていません。git の履歴も見ていません。node は動かしていません。

## 置いた仮定

1. 文書の中のリンク先(fetch-router の README、render-middleware の README、headers の Filename Safety、data-schema など)は読んでいません。リンク先だけが答えている問いも「黙っている」にしています。照合で「ほかの文書だけ」になる行があると思います。
2. コード例が示す使い方も条項として扱いました。コード例から読み取れることは「根拠あり」にし、根拠の場所に「コード例」と書きました。
3. 文書どうしが違うことを言っているように見える行(F-53 の form-data-parser の Features と Usage、F-54 の multipart-parser の Features と Usage)は、どちらの文書も答えているので「根拠あり」にし、根拠の場所に食い違って見えることを書きました。F-72(03 の formData() の表と parseFormData)は、JSON の POST をどう扱うかをどちらの文書もはっきり言っていないため「黙っている」にしました。
4. 「根拠あり」にした行のうち、文書から読み取れるが明記はされていないものは、根拠の場所に「と読める」「明記は〜のみ」と書きました。照合で判定を見直す必要があります。
5. 場所の列は「ファイル名#節」と書きました。節の名前は文書の見出しのアンカー({#...})があればそれを、なければ見出しを小文字にしてハイフンでつないだものを使いました(自分で作った名前なので、文書のアンカーと一致しないことがあります)。
6. 12-errors-and-cancellation.md の「中止をログしない」の約束と、011 の「中止の理由で reject する」の約束は、同じ値(router.fetch の reject)に触れるので掛け合わせました(W-17)。
7. 出どころの振り分けは自分の判断です。1 つの問いが複数の出どころに当てはまるときは、最も近いと思った 1 つにしました。
8. 行の数: 239 行(自由 98、待ち 32、相手側 8、値 19、入力の構造 31、否定形の言い切り 25、コールバック 26)。初期分類は 239 行中、根拠あり 32 行(13%)、黙っている 207 行(87%)です。
9. ハッシュ: ledger-before-collation.tsv の sha256 は 7e2a7ad2d26fb9cbd44701a5d3fbd51a1a10f226ff1aa293a09ca614e6b2326a です(この assumptions.md を書く前に取りました)。

## 弱点

- 一人で 5 分ほどで作ったため、行の重なり(同じ問いを違う出どころから書いたもの)が残っている可能性があります。例えば、同期の処理関数と中止の組み合わせは W と N の両方にあります。
- 自由の行が多く、相手側の行が少ないです(239 行中 8 行)。
- 初期分類はすべて私が付けたもので、別の手で確かめていません。
