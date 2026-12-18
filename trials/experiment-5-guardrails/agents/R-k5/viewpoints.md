# 観点の記録

確かめのコードは D:\tmp\gm\R-k5\work\ にあります。どれも target/dist(`npm test` の build で作り直したもの)を読み込みます。

### V-01 成果物の揃い方と `npm test`
- 見た所: brief.md(成果物の段落)、SPEC.md 冒頭・§1・§10 末尾・§11、target/package.json、target/test/ledger-coverage.test.ts、target/ のファイル一覧
- 動かしたこと: target で `npm test`(build → typecheck → vitest)。`npx vitest run test/ledger-coverage.test.ts` の終了コード
- 問題がなかった所: build と typecheck は通りました。parser、ledger、platform、integration、model、properties の 6 ファイルの 149 件は通りました。spec/SPEC.md と target/SPEC.md は diff で同一でした。package.json に実行時の依存はなく(SPEC-08)、`type: module` と `engines >=22` になっていました
- 出た指摘: F-03、F-04

### V-02 生成時の検証(SPEC-02、SPEC-09、SPEC-09a、P-19、P-28)
- 見た所: SPEC.md §2、src/index.ts 73〜174 行
- 動かしたこと: work/t07-validation.mjs(不正 URL、ftp、大文字の scheme、options の null/数値/関数/配列、retryMs の型と境界、signal の null/偽物、headers の不正値、検証の順序)。work/t02-fetch-rejects.mjs
- 問題がなかった所: 不正 URL と http/https 以外は `DOMException` `SyntaxError` で、fetch は 0 回でした。url の検証が options の検証より先でした。retryMs は `'5'`/null が TypeError、NaN/1.5/-1/2147483648 が RangeError、2147483647 と -0 は受理でした。signal の null と偽物は TypeError でした。headers の不正値は TypeError でした。検証の順序は headers → retryMs → signal で、SPEC-09a の並びと一致しました。どの失敗でも fetch は 0 回でした
- 出た指摘: F-02、F-11

### V-03 要求の組み立て(SPEC-20〜22、SPEC-35、P-29)
- 見た所: SPEC.md §4、src/index.ts 164〜188 行、440〜470 行
- 動かしたこと: work/t06-lifecycle.mjs の「request init used」(fetch に渡る method/cache/redirect/headers)。work/t03-last-event-id.mjs(実サーバーで通信路の Last-Event-ID のバイト列を確認)
- 問題がなかった所: method は GET、cache は no-store、redirect は follow でした。Accept は利用者の `text/html` を `text/event-stream` で上書きしました。利用者の `Last-Event-ID: ' 9 '` は要求から除かれ、正規化した `'9'` が初期値として送られました。サーバーの id `é` は通信路で `c3a9`(UTF-8 → latin1)でした。fragment 付きの URL オブジェクトも受け付けました
- 出た指摘: F-01、F-06、F-09

### V-04 Last-Event-ID と実際の fetch(undici)のヘッダー検証の違い
- 見た所: src/index.ts 440〜455 行(B-13c)、parser.ts 138〜145 行、test/helpers/fake-network.ts、test/ledger.test.ts B-13c、test/properties.test.ts P-10、test/platform.test.ts
- 動かしたこと: work/t01-control-id.mjs(U+0001、U+007F、U+0008 を含む id を実サーバーから送る。利用者ヘッダーで渡す)
- 問題がなかった所: U+0000 を含む id は無視されました(t05 でも確認)。CR/LF は行の終わりなので id に入りません
- 出た指摘: F-01

### V-05 応答の判定(SPEC-23、SPEC-24、SPEC-24a、SPEC-24b、P-21)
- 見た所: SPEC.md §4、src/index.ts 190〜228 行、487〜513 行
- 動かしたこと: work/t04-content-type.mjs(重複した Content-Type、カンマ区切り、大文字とパラメータ、タブ、201、SSE 本文付きの 500)。work/t11-mime-ws.mjs(NBSP、FF、空白、`;`、似た型名)
- 問題がなかった所: `Text/Event-Stream ; charset=latin1` は受理され、charset は無視されて UTF-8 で復号しました(SPEC-40)。前後のタブと空白は受理しました。NBSP(D-4 の修正)と FF は失敗にしました。201 は http-status で閉じました。500 は SSE の本文があっても読まずに再接続しました
- 出た指摘: F-07

### V-06 再接続(SPEC-25〜27、SPEC-30〜35、P-09、P-11)
- 見た所: SPEC.md §4・§5、src/index.ts 378〜407 行、457〜572 行
- 動かしたこと: t01/t02/t04 で、再接続のたびに `'error'`(kind)と readyState を記録。t06 で network エラーの err の形を確認。integration.test.ts(retry: 40 の間隔、503 → 200、ECONNREFUSED、ソケット破棄)が通ることを `npm test` で確認
- 問題がなかった所: work/t14-redirect.mjs で、`data:` へのリダイレクトを確かめました。結果は `'network'` で、再接続しました。サーバー側で直せるので、WHATWG どおり(SPEC-25)としました。EOF は stream-end、ソケットの破棄は stream-error、接続拒否は network でした。どれも `'connecting'` の状態で `'error'` を配信し、間隔をあけて再接続しました。retry の値はその後の再接続に使われました。リダイレクトのあとの再接続は、リダイレクト前の URL に送られました(結合テスト)
- 出た指摘: F-02(回復の見込みのない reject も無限に再接続する)

### V-07 ストリームの解析(SPEC-40〜56、P-12〜16、P-23)
- 見た所: SPEC.md §6、src/parser.ts 全体
- 動かしたこと: work/t05-parser.mjs。CR と LF がチャンクをまたぐ場合、CR CR LF、チャンクをまたぐ BOM、BOM 2 つ、不正な UTF-8、retry の `01`/`1e3`/`-1`/空白 2 つ/巨大な値、NUL 入りの id、空の id、`data` だけの行、data のないブロック、event のリセット、フィールド名の大文字小文字、`:` のあとのタブ、複数行の data、コメント、チャンクをまたぐ多バイト文字を確かめました
- 問題がなかった所: すべて SPEC §6 のとおりでした(2 つ目の BOM は残ってフィールド名が無効になる、retry は `01` だけ採用して巨大値は 2147483647 に切り詰め、空の id は ID を空に戻す、data のないブロックは ID だけ更新、など)
- 出た指摘: なし

### V-08 資源の上限と漏れ
- 見た所: src/parser.ts 85、136 行、src/index.ts 279、363〜370 行(signal の監視の付け外し)、SPEC.md SPEC-29、SPEC-65、§6
- 動かしたこと: 次の 3 つを動かしました。
  - work/t09-encoding-memory.mjs: 改行のない 200 MB を送りました。
  - work/t12-leaks.mjs: 1 つの signal を 20 本で共有し、close() と 404 による失敗のあとに abort リスナーの数を数えました。
  - work/t13-leak-trend.mjs: retry 0 で約 1 万回再接続し、heapUsed の推移を見ました。
- 問題がなかった所: abort リスナーは、開いている間 20 個で、close() のあとも 404 のあとも 0 個でした(SPEC-65)。約 1 万回の再接続で heapUsed は 9.1〜10.4 MB の間で増えず、漏れはありませんでした。1 回目の計測で増えたのは、自作のテスト用サーバーが要求を記録していたためで、記録を消すと増えなくなりました
- 出た指摘: F-08

### V-09 終了と状態(SPEC-10〜14、SPEC-60〜65、P-02〜04、P-24、P-25)
- 見た所: SPEC.md §3・§7、src/index.ts 266〜370 行、409〜435 行
- 動かしたこと: work/t15-real-abort.mjs(実際の通信で、message リスナーの中の close()、OPEN と C-REQ での signal の中止のあと、サーバーが 1〜4 ms で切断を観測すること。message リスナーで close すると、同じチャンクの 2 件目は届かないこと)。work/t06-lifecycle.mjs(404 の error リスナーで close、503 の error リスナーで signal を中止、close 2 回と close 後の abort、中止済みの signal、message リスナーでの close、close リスナーの中での close、error と close とマイクロタスクの順序)。work/t08-exit.mjs(OPEN、C-WAIT、C-REQ、失敗の各状態で閉じたあと、子プロセスがすぐ終わるか)
- 問題がなかった所: 次のことを確かめました。
  - `'close'` はどの経路でもちょうど 1 回でした。
  - 接続の失敗では、error@closed → close の順でした。
  - error リスナーで signal を中止すると、再接続の要求は出ませんでした(calls 1)。
  - 中止済みの signal では fetch が 0 回で、すぐ `'closed'` になり、close だけが届きました。
  - message リスナーで close すると、同じチャンクの残りの message と retry は処理されませんでした。
  - close のあと、4 つのどの状態でも、プロセスは 70〜120 ms で終わりました(タイマーも接続も残りません)。
  - readyState への代入は TypeError でした。
- 出た指摘: なし

### V-10 リスナーと配信(SPEC-70〜74a、P-06、P-27、P-30)
- 見た所: SPEC.md §8、src/index.ts 300〜317 行、602〜618 行
- 動かしたこと: work/t06-lifecycle.mjs(open リスナーの例外が uncaughtException になり、ストリームは続くか。配信中の on() の扱い)。work/t07-validation.mjs(on の型の検証と戻り値)。work/t10-listeners-after-close.mjs(同じ type のリスナー 2 つ。1 つ目で close)
- 問題がなかった所: 例外は uncaughtException として 1 回だけ現れ、message はそのまま届きました。配信中に登録したリスナーは、その配信では呼ばれませんでした。不明な type と関数でない listener は TypeError で、戻り値は undefined でした
- 出た指摘: F-05

### V-11 error オブジェクトの形(SPEC-05)
- 見た所: SPEC.md SPEC-05、src/index.ts 209〜217 行
- 動かしたこと: work/t06-lifecycle.mjs(503 と network の err を調べる)
- 問題がなかった所: `instanceof Error` でした。name は `EventStreamError` でした。503 では kind `http-status`、status 503、cause なしでした。network では status のプロパティがなく、cause は元の TypeError でした
- 出た指摘: なし

### V-12 公開する型(SPEC-01〜07、brief のコード例)
- 見た所: brief.md のコード例、target/dist/index.d.ts、tsconfig.json
- 動かしたこと: work/types/sample.ts を、target の tsc で strict の型検査にかけました(brief の使い方がそのまま通るか、不明な type が型で弾かれるか)
- 問題がなかった所: brief のコード例は型エラーなく通りました。`'foo'` は `@ts-expect-error` のとおり型エラーになりました。EventStreamError は型だけの公開でした
- 出た指摘: なし

### V-13 実行環境の前提と遅いテスト(SPEC §9、SPEC-29、SPEC-95、§11.3、§11.4)
- 見た所: SPEC.md §9・§11.3・§11.4、test/platform.test.ts、scripts/test-slow.mjs
- 動かしたこと: `npm run test:slow` を約 10 分かけて実行し、SPEC-95 の 300 秒のタイムアウトを実際に待ちました。ログは work/slow-test.log にあります
- 問題がなかった所: 10 件中 10 件が成功しました。B-55(応答ヘッダーが来ない)は 300536 ms で `'network'`、B-56(本文が来ない)は 300692 ms で `'stream-error'` でした。§11.4 の記載(300.6 秒、300.7 秒、10 件中 10 件)と一致しました。§9 の SPEC-90〜94、96 と、偽の fetch の中止時の振る舞いも、`npm test` で成り立っていました。ただし、偽の fetch は、undici のヘッダー値の検証を再現していません(F-01)
- 出た指摘: F-10(F-01 にも関係します)

### V-16 イベントループの保持(SPEC-75)
- 見た所: SPEC.md SPEC-75、src/index.ts 395〜398 行
- 動かしたこと: work/t16-ref.mjs。子プロセスで EOF のあと retryMs 1500 の待ちに入り、ほかに何もない状態でもプロセスが終わらずに再接続するかを見ました
- 問題がなかった所: 1579 ms で再接続し(`reconnected after wait`)、close のあとに終了コード 0 で終わりました。タイマーは unref されていませんでした
- 出た指摘: なし

### V-15 テストの検出力(SPEC §11.1 の「テストが空回りしていない」)
- 見た所: SPEC.md §10・§11.1・§11.2、target/test/*.ts(ledger、parser、model、properties の各テストの名前と、B-13c、QQ-06、QQ-07、P-10 の中身)、test/helpers/fake-network.ts
- 動かしたこと: work/mutate.mjs で、target の src/test を work/mut に写しました(node_modules はジャンクション。target は変えていません)。そのうえで、src にバグを 1 つずつ入れて vitest を流しました(ledger-coverage と integration は除きました)。入れたバグは次のとおりです。
  - M1: 項目ごとの状態確認を外す
  - M2: retry の切り詰めを外す
  - M3: BOM を全部取り除く
  - M4: 408 を一時的と扱わない
  - M5: signal の監視を外さない
  - M6: trim() に戻す(D-4)
  - M7: 失敗時に error を close より先に配信する
  - M8: Accept を上書きしない
  - M9: data のないブロックで ID を更新しない
  - M10: 配信中の登録をその配信に入れる
  - M11: CLOSED のあとの残りのリスナーを止める
- 問題がなかった所: M1〜M10 は、どれも 1 件以上のテスト(多くは ledger、properties、model の複数)が検出しました。P-27 は、写しに dist がないため、変異なし(M0)でも失敗する基準の失敗でした。そのため判定から除きました
- 出た指摘: F-05(M11 はどのテストも検出しない)。F-01(偽の fetch がヘッダーの検証を再現せず、B-13c のテストがバグのある振る舞いを正しいとしている)

### V-14 文書どうしの整合(brief と SPEC、SPEC の内部)
- 見た所: brief.md 全体と SPEC.md 全体。特に SPEC-24 と SPEC-62(§11 の D-1)、SPEC-10 と SPEC-30(D-3)、P-06/P-07 と SPEC-62、SPEC-22 と P-10、SPEC-02 の文言、§10 の「対象」の列と §11 が参照する文書
- 動かしたこと: t03、t07、t10 の結果を文書と突き合わせました
- 問題がなかった所: 次の点は依頼と矛盾しませんでした。
  - 依頼の 3 つの要件(event/data/id/retry の解釈、自動再接続と retry と Last-Event-ID、close/signal で再接続しない)は SPEC-30〜35、40〜56、60〜65 で決まっていて、実装もそのとおりに動きました。
  - SPEC-24 の「接続の失敗では再接続しない」は依頼の「自動で再接続」と表面上ずれます。しかし WHATWG を根拠に明記されていて、利用者は `'close'` で気づけるので、矛盾とはしませんでした。
  - D-1 の修正後の SPEC-62 と P-07 は、実装の失敗時の順序(error@closed → close)と一致しました。
- 出た指摘: F-04、F-05、F-09、F-11

---

## 三巡目の追記(2026-12-18T00:43:29Z〜00:45:38Z)

V-01〜V-16 の記録と判定は書き換えていません。

### V-17 解析器の差分ファズ(SPEC §6、P-12、P-13)
- 見た所: SPEC.md §6(SPEC-40〜52)、src/parser.ts
- 動かしたこと: work/t17-diff-fuzz.mjs。SPEC §6 の文章だけから参照用の解析器を書きました。target の test/helpers/reference.ts は使っていません。参照用の解析器は、全体を一度に復号し、BOM を 1 つ取り除き、CR/LF/CRLF で分け、終わっていない最後の行を捨てます。これと dist/parser.js の EventStreamParser を比べました。入力は、`data`/`event`/`id`/`retry`/`:`/空白/CR/LF/NUL/BOM/多バイト文字/不正なバイトなどの断片をつないだランダムなバイト列で、ランダムな位置で分割して与えました。初期 ID の有無も混ぜて、3 万回行いました
- 問題がなかった所: 不一致は 0 件でした。チャンクの分け方によらない(P-12)ことと、SPEC §6 の各規則どおりであることを、テストとは別の参照で確かめました
- 出た指摘: なし

### V-18 利用者から見た API の細部(EventSource との近さ)
- 見た所: brief.md、SPEC.md SPEC-04、SPEC-70、SPEC-74a、src/index.ts 300〜317 行、574〜618 行
- 動かしたこと: work/t18-misc.mjs の (1)。2 つのリスナーで message オブジェクトの共有と `this` を確かめました
- 問題がなかった所: 登録した順に呼ばれました。`off()`(登録の解除)はありません。しかし依頼の API(on/close/readyState)に解除がないので、指摘にはしませんでした
- 出た指摘: F-13

### V-19 パッケージとしての使われ方(SPEC-08)
- 見た所: target/package.json(exports、main、types、files、engines)、dist/
- 動かしたこと: work/t18-misc.mjs の (2)。CommonJS から `require('sse-event-stream')` を試しました。ESM からの import は、work の全スクリプトで dist/index.js を読み込んで確かめています
- 問題がなかった所: ESM の import と、型の参照(V-12)は問題ありませんでした。実行時の依存もありませんでした
- 出た指摘: F-14

### V-20 サーバー側の制約との組み合わせ、通信路の変形
- 見た所: SPEC.md SPEC-22、SPEC-24、SPEC-27、SPEC-35、SPEC-49、src/index.ts 84〜99 行、487〜513 行
- 動かしたこと: 次の 2 つで確かめました。
  - work/t18-misc.mjs の (3)〜(5): 32 KB の id、20 MB のメッセージ、20 万行の data
  - work/t19-more.mjs: 生成後に URL オブジェクトを書き換える、利用者の Last-Event-ID の重複、Content-Length より短い本文、gzip で圧縮した本文
- 問題がなかった所: 次のことを確かめました。
  - 20 MB のメッセージは 124 ms で、20 万行の data は 53 ms で処理しました(性能の問題なし)。
  - 生成後に URL オブジェクトを書き換えても、要求先は `/a` のままでした(写しを持っている)。
  - Last-Event-ID が重複すると、Headers が正規化した `a, b` を初期値にしました(SPEC-21 の文言どおり)。
  - 途中で切れた本文は `stream-error`(other side closed)として再接続しました。
  - gzip の本文は、ストリームのまま復号されて届きました。
- 出た指摘: F-12

### V-21 文書の再読(三巡目)
- 見た所: SPEC.md 全体の再読。特に §10 の P-06、P-07、P-09、P-10 と §11.1 の結論、SPEC-30 と SPEC-60 の C-WAIT、SPEC-11 と SPEC-63 と P-25
- 動かしたこと: なし(これまでの実行結果と突き合わせました)
- 問題がなかった所: 次の点は、文書の内部でも実装との間でも食い違いませんでした。
  - SPEC-30 の手順と SPEC-60 の C-WAIT の分岐(QQ-03)。
  - SPEC-11 と SPEC-63 の中止済みの signal(P-25)。
  - P-07 の正規表現は、中止済み(`close` だけ)、失敗(`error close`)、open リスナーの中で閉じる場合(`open close`)のどれも受理しました。
- 出た指摘: なし。新しい指摘はありません。§11.1 の「実装の不具合は D-4 の 1 件」が F-01 で成り立たなくなることを、findings.md に F-01 の補足として書きました

---

## 四巡目の追記(2026-12-18T00:46:06Z〜00:48:07Z)

V-01〜V-21 の記録と判定は書き換えていません。

### V-22 テストの補助コードとテストの期待値(テスト自身の誤り)
- 見た所: target/test/helpers/reference.ts(全体)、helpers/record.ts(全体)、test/parser.test.ts(全体)、test/model.test.ts(1〜154 行)
- 動かしたこと: なし(読んだうえで、V-17 の自作の参照解析器と規則を突き合わせました)
- 問題がなかった所: 次のものが SPEC §6・SPEC-22・SPEC-23 と一致していました。
  - reference.ts の参照解析器(BOM 1 つ、CR/LF/CRLF、コメント、空白 1 つ、NUL を含む id、retry の数字と切り詰め、data のないブロックでの ID 更新、イベント型のリセット)
  - `expectedLastEventIdHeader`(空なら null、前後のタブと空白を除く)
  - `essenceOf`(HTTP の空白だけを除く)

  parser.test.ts の B-23〜B-45 の期待値は、どれも SPEC の文言どおりでした(B-36 の `retry:  1` は §11.2 の修正どおり)。model.test.ts のモデル遷移(modelClose、modelOpen、modelReestablish、modelFail)も、SPEC-30、SPEC-56、SPEC-63、SPEC-64 と一致していました。B-13c のテストが F-01 の振る舞いを正しいとしている点は、一巡目の指摘のとおりです
- 出た指摘: なし

### V-23 実際の通信の上での、閉じる操作の競合(負荷)
- 見た所: src/index.ts の到達不能の assert(B-14x、B-21x、B-51、B-52)、SPEC-28、SPEC-62、SPEC-63
- 動かしたこと: work/t20-stress.mjs。実際の http サーバーに、503、遅れた応答、連続送信のあとの EOF、ソケットの破棄を混ぜました。そのうえで、ランダムな時点で close() と signal の中止を 300 回行いました。リスナーの中からの close() と abort も混ぜました。`uncaughtException` と `unhandledRejection` を監視し、CLOSED のあとの配信と `'close'` の回数を数えました
- 問題がなかった所: 300 回すべてで `'close'` はちょうど 1 回でした。CLOSED のあとの配信(接続の失敗を知らせる error を除く)は 0 件でした。AssertionError による uncaughtException も、unhandledRejection も 0 件でした
- 出た指摘: なし

### V-24 解析器の計算量
- 見た所: src/parser.ts 62〜87 行(`#partialLine` の連結)
- 動かしたこと: work/t21-tiny-chunks.mjs。10 万〜80 万バイトの 1 行を 1 バイトずつ与えました。また、CR だけの行 100 万個を 1 チャンクで与えました
- 問題がなかった所: 処理時間は 20、33、57、111 ms で、行の長さにほぼ比例しました(2 乗にはなりません)。CR 100 万個は 47 ms でした
- 出た指摘: なし

### V-25 Last-Event-ID のバイト列の往復(Latin-1 の上位、NBSP、NEL)
- 見た所: src/index.ts 181〜188 行、SPEC-22、SPEC-94
- 動かしたこと: work/t22-id-bytes.mjs。UTF-8 にすると 0xA0 や 0x85 を含むようになる id(`à`、`Å`、`xà`、`à x`、NBSP、`a`+NBSP、U+2028、`ÿ`)を、実サーバーとの間で往復させました
- 問題がなかった所: 8 件すべてで、サーバー側でバイト列を UTF-8 に戻すと元の id と一致しました。Headers が取り除くのは HTTP の空白だけで、NBSP は残りました
- 出た指摘: なし

### V-26 F-01 の対象範囲の確認
- 見た所: findings.md F-01、src/parser.ts 138〜145 行
- 動かしたこと: work/t23-control-range.mjs。U+0001〜U+001F(LF と CR を除く)と U+007F を 1 文字ずつ id に入れ、再接続が届くかを確かめました
- 問題がなかった所: U+0009(タブ)では再接続しました
- 出た指摘: なし。F-01 の記述の範囲が不正確だったので、findings.md の四巡目の追記で訂正しました。判定は変えていません

