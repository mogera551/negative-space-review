# 観点の記録

### V-01 公開 API・入口・成果物の形(SPEC-01〜05、SPEC-10〜19、第 2 節)
- 見た所: `spec/brief.md`、`spec/SPEC.md` 第 1・2 節、`target/src/index.ts`、`target/src/types.ts`、`target/package.json`、`target/tsconfig*.json`、`target/dist/`
- 動かしたこと: `spec/SPEC.md` と `target/SPEC.md` の diff(同じ)。src を `work/dist-check` にビルドし、`target/dist` と比べた(.map のパスを除いて同じ)。`work/exports.mjs` で `dist/index.js` を読み込み、公開されているものを出した(`['createUploadQueue']`)。IPv6 の endpoint(`http://[::1]:port/up`)で 1 件送った(done)。
- 問題がなかった所: 公開されるのは `createUploadQueue` と型だけ。関数名・引数・イベント名は brief のとおり(SPEC-05)。実行時の依存はない(SPEC-02)。dist は src と合っている。`exports` は `.` だけで、`createQueueWith` は exports を通しては見えない。
- 出た指摘: なし

### V-02 引数の検査(SPEC-35、SPEC-36、SPEC-61、PQ-14、PQ-15)
- 見た所: `spec/SPEC.md` SPEC-35・36・61・74、`target/src/validate.ts`
- 動かしたこと: `work/validate.ts` で、options・endpoint・concurrency・retries・add・cancel・on に、正しくない値を 40 通りほど渡した
- 問題がなかった所: options が undefined、endpoint の欠落・ftp:・相対 URL・`?`・`#` は TypeError。concurrency が 0・1.5・NaN・Infinity なら RangeError、'2'・null なら TypeError。retries が -1 なら RangeError、0 と -0 は受け付ける。name の空・`a//b`・`/a`・`../a`・対になっていないサロゲートは TypeError。ArrayBuffer・Uint8ClampedArray・Int8Array は TypeError、Buffer は受け付ける。cancel に数を渡すと TypeError、知らない id では何もしない。on に知らないイベント名・`toString`・`__proto__`・関数でない listener を渡すと TypeError。どの場合も、待ち行列は変わらない(送り手が呼ばれない)。
- 出た指摘: F-10

### V-03 URL の組み立てと要求の形(SPEC-20、SPEC-35、SPEC-45、SPEC-52、SPEC-65、SPEC-74、INV-04、PQ-13、PQ-22)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/validate.ts` の encodeName、`target/src/transport.ts`、`target/src/queue.ts` の add
- 動かしたこと: `work/progress.ts`(本物のサーバー。name `dir/a b?c#d%e`・`empty`・`x!'()*~日本`、endpoint の末尾が `/`、add の後に data を 0 で埋める)。`work/perf.ts` の後半(subarray を渡してから、元の配列を書き換える)
- 問題がなかった所: method は PUT。パスは `/base/dir/a%20b%3Fc%23d%25e` のように、部分ごとに encodeURIComponent される。末尾の `/` は 1 つ除かれる。Content-Type と Content-Length が付き、ほかに付くのは Host と `Connection: close` だけ。本文は add の時点の内容(書き換えは届かない。subarray も範囲どおりに複製される)。0 バイトの本文も送れる。
- 出た指摘: F-08(error.message に入る URL の資格情報)

### V-04 状態コードと失敗の分類(SPEC-22b、SPEC-30、SPEC-31、SPEC-38、SPEC-60、SPEC-71、SPEC-73、SPEC-75、PQ-07、PQ-08)
- 見た所: `spec/SPEC.md` 該当の節と第 9 節 #2、`target/src/classify.ts`、`target/src/errors.ts`、`target/src/transport.ts`
- 動かしたこと: `work/status.ts` で、本物のサーバーから 101・302・429・600・999 を返した。早い 413 / 503(本文を読まずに返す)を、本文 10 B・5 MB・50 MB で送った。`work/p01.ts` で、接続を壊し続けるサーバーに 200 回送った。
- 問題がなかった所: 302 は送り直さずに failed(`HTTP 302 Found`、cause `{status:302}`)。429 は送り直す(retries 1 で 2 回)。600・999 は送り直さずに failed。接続を壊すと ECONNRESET のまま送り直し、到着はちょうど retries + 1 回(200 回すべて)。
- 出た指摘: F-01、F-02、F-05

### V-05 送り直しと待ち時間(SPEC-22a、SPEC-22c、SPEC-33、SPEC-34、SPEC-66、PQ-10、INV-03、INV-08)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の `#onResult`、`#onRetryTimer`、`resume`、`retryDelayMs`
- 動かしたこと: `work/logic.ts` の [3]・[6](偽の送り手と偽の時計)
- 問題がなかった所: 待ち時間の列は 250, 500, 1000, 2000, 4000, 8000, 10000, 10000(上限 10 秒)で、retries 8 なら試行は 9 回、最後は failed。一時停止中に満了した送り直しは始まらず、枠を持ち続ける。それを cancel すると、一時停止中なので次の項目は始まらない。resume の後に onIdle が解決する。
- 出た指摘: なし

### V-06 同時に送る数と同じ name(SPEC-21、SPEC-22d、SPEC-44、SPEC-51、SPEC-54、INV-01、INV-09、PQ-12、PQ-21)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の `#pump`・`#takeStartable`、`target/test/properties-inv-p.test.ts` INV-01・INV-05、`target/test/helpers/server.ts`
- 動かしたこと: `work/early.ts`(サーバーが状態行を先に返し、本文をゆっくり読む)、`work/logic.ts` [1]、`work/perf.ts`
- 問題がなかった所: 偽の送り手で見る限り、枠には送信中と再送待ちの両方が数えられる。同じ name の後の項目は止め、後ろの別の name の項目を先に始める。サーバーが本文を読み終えてから応答する場合、同時に開く要求は concurrency 以下。
- 出た指摘: F-03、F-11、F-13

### V-07 進みのイベント(SPEC-39、SPEC-67、PQ-06)
- 見た所: `spec/SPEC.md` SPEC-39・67、`target/src/queue.ts` の `#startAttempt`・`#onProgress`・`#onResult`、`target/src/transport.ts` の writeMore
- 動かしたこと: `work/progress.ts`(200,000 バイト・0 バイト・5 バイト)、`work/early.ts 200 1 64`
- 問題がなかった所: 進みは `0 → 65536 → 131072 → 196608 → 200000 → done` で、64 KiB ごとに出て減らない。0 バイトでは `0/0` が 1 回出て done。決着した後の書き込み完了は、進みとして知らされない。
- 出た指摘: F-04

### V-08 時間切れ(SPEC-32、SPEC-68、PQ-09)
- 見た所: `spec/SPEC.md` SPEC-32・68、`target/src/transport.ts`
- 動かしたこと: `work/timeout.ts`(idleTimeout 300 ms。応答しない / 本文を読まない / 状態行の後で止まる)、`work/granularity.ts`
- 問題がなかった所: 応答しない場合と、本文を読まない場合は、どちらも TimeoutError(name は `'TimeoutError'`)で送り直し、試行は retries + 1 回で failed。状態行の後で止まる場合は、状態行で done になる。
- 出た指摘: F-09

### V-09 取消(SPEC-40〜42、SPEC-63、PQ-02〜05)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の cancel・`#flush`
- 動かしたこと: `work/logic.ts` [3]・[4]・[5]、`work/cancel-real.ts`(本物のサーバー、256 MiB を送っている最中に cancel)
- 問題がなかった所: 本物のサーバーで送信中に cancel すると、接続は本文の途中(約 22 MB)で切れ(`finished=false`)、次の項目がすぐ始まって done になり、onIdle も解決する。取り消した項目には、done も failed も出ない。add と同じ同期区間で cancel すると、イベントは 0 件で、送り手の signal は中断され、onIdle は解決する。リスナーの中から別の項目を cancel すると、その項目の配っていないイベントは配られず、要求は中断される。一時停止中に満了していた送り直しの cancel も効く。知らない id では何もしない。
- 出た指摘: なし

### V-10 一時停止と再開(SPEC-23、SPEC-23a・b、SPEC-24、SPEC-24a、P-03〜P-07)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の pause・resume・`#pump`
- 動かしたこと: `work/logic.ts` [3](停止中の満了 → cancel → resume)
- 問題がなかった所: 停止中は `#pump` が何も始めない。満了した送り直しは retryDue として残り、resume で add の順に始まる。pause は送信中の要求に触れない。
- 出た指摘: なし

### V-11 onIdle(SPEC-25、SPEC-25a・b、SPEC-46、SPEC-47、SPEC-62、INV-05、INV-07、PQ-16〜18)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の `#idle`・onIdle・`#flush`
- 動かしたこと: `work/logic.ts` [2]・[3]・[5]、`work/early.ts`、`work/status.ts 101`
- 問題がなかった所: done のリスナーの中で add すると、その項目が終わるまで onIdle は解決しない。停止中で待ちが残っていれば解決せず、resume して終われば解決する。失敗しても reject しない。
- 出た指摘: F-01(101 で解決しなくなる)、F-03(解決したとき、要求がまだ開いている)

### V-12 イベントの配り方とリスナー(SPEC-48〜50、SPEC-64、PQ-19、PQ-20)
- 見た所: `spec/SPEC.md` 該当の節、`target/src/queue.ts` の on・`#enqueue`・`#flush`・`#deliver`、`defaultInternals`
- 動かしたこと: `work/listener-throw.mjs`(既定の組み立てで、done のリスナーが例外を投げる)、`work/logic.ts` [7]
- 問題がなかった所: 例外を投げても 2 番目のリスナーは呼ばれ、onIdle は解決し、例外は後で uncaughtException として投げ直される(SPEC-50 のとおり)。公開メソッドの中ではリスナーを呼ばない。配っている最中に足したリスナーは、そのイベントでは呼ばれない(slice している)。
- 出た指摘: F-14

### V-13 テストの実行と安定性(SPEC-04、第 7 節、第 8 節)
- 見た所: `target/package.json` の scripts、`target/test/*.test.ts`(INV・P・PQ の作り、traceability)、`target/test/helpers/*.ts`、`target/test/model.test.ts` の状態の数え方
- 動かしたこと: `npm test` を 2 回。`node --test` だけを 3 回。`work/repeat.mjs` で P-01 を 15 回。`work/p01seed.mjs` で、失敗した seed の入力列と、name が重なる割合を出した。
- 問題がなかった所: 型の検査(`tsc -p tsconfig.test.json`)は通る。ledger.md を読むもの以外のテスト(モデルベーステスト、ミューテーションで見つけたものを含む)は、P-01 の不安定さを除いてすべて通る。第 7 節の INV・P・PQ はどれも fast-check(`fc.assert` か、それを包む scenarioProperty / randomRun)で書かれている。
- 出た指摘: F-06、F-07

### V-14 文書の整合(brief と SPEC、SPEC の中)
- 見た所: `spec/brief.md` 全体、`spec/SPEC.md` 全体(第 0〜9 節)
- 動かしたこと: なし(F-11 は `work/logic.ts` [1] で確かめた)
- 問題がなかった所: brief の API・既定値(concurrency 2、retries 3)・PUT `{endpoint}/{name}`・pause / resume / onIdle は、SPEC 第 2・3 節にそのまま入っている。Q-01〜Q-24 は SPEC-30〜54 に、Q2-01〜16 は SPEC-60〜75 に、それぞれ漏れなく割り当てられている。SPEC-23 と SPEC-34、SPEC-25 と SPEC-46・62 は食い違っていない。
- 出た指摘: F-02、F-04、F-11、F-12、F-15、F-16

### V-15 資源と性能(SPEC-53、PQ-23)
- 見た所: `target/src/queue.ts` の `#pump`・`#takeStartable`・cancel、`target/src/transport.ts`
- 動かしたこと: `work/perf.ts`(同じ name / 別の name で、5,000〜40,000 件 add)
- 問題がなかった所: 別の name なら 40,000 件の add は 57 ms。終わった項目は `#byId` から外れる。
- 出た指摘: F-13、F-03(onIdle の後も本文を送り続ける)

### V-16 HTTPS
- 見た所: `target/src/transport.ts` 81–86 行
- 動かしたこと: なし(証明書を用意できないため、動かしていない)
- 問題がなかった所: `https:` なら node:https を使い、`agent: false` で、証明書の検査は既定のまま(無効にしていない)。TLS の失敗は 'error' として通信の失敗の扱いになる(SPEC-22b)。
- 出た指摘: なし

---

## 追加の一巡(2026-12-18T00:40:27.838Z から)

前の V-01〜V-16 の判定は変えていない。V-06 への補足は、この節の最後に書いた。

### V-17 実際の通信での「同じ name を同時に送らない」(SPEC-44、PQ-12)
- 見た所: `spec/SPEC.md` SPEC-44・PQ-12、`target/src/queue.ts` の `#takeStartable`、`target/src/transport.ts`、`target/test/properties-pq.test.ts` PQ-12
- 動かしたこと: `work/early.ts 200 2 64 same`(同じ name の 64 MiB を 2 件。早い 200)
- 問題がなかった所: サーバーが本文を読み終えてから応答する場合は、同じ name の要求は重ならない(前の一巡の `work/early.ts` 503 の場合も、別の項目どうしでは重ならなかった)。
- 出た指摘: F-17

### V-18 動かす Node の版とテストの実行環境(SPEC-01、SPEC-04、第 8 節)
- 見た所: `target/package.json`(engines・scripts)、`target/tsconfig.json`(rewriteRelativeImportExtensions・allowImportingTsExtensions)、`spec/SPEC.md` 第 8 節
- 動かしたこと: `node --no-experimental-strip-types --test test/traceability.test.ts`、同じフラグで dist を読み込んだ
- 問題がなかった所: dist は `.ts` の import を `.js` に書き換えてあり、型除去がなくても動く。実行時の依存はない。
- 出た指摘: F-18

### V-19 送り直しの間隔とサーバーの指示(SPEC-30、SPEC-33)
- 見た所: `spec/SPEC.md` SPEC-30・33、`target/src/queue.ts` の `#onResult`、`target/src/transport.ts` の TransportResponse
- 動かしたこと: `work/retry-after.ts`(`Retry-After: 5` 付きの 429 を 2 回)
- 問題がなかった所: 間隔は SPEC-33 のとおり(約 250 ms、約 500 ms)。3 回目で done。
- 出た指摘: F-19

### V-20 取消と一時停止の組み合わせについての文書の書き方(SPEC-23、SPEC-40、PQ-03)
- 見た所: `spec/SPEC.md` SPEC-23・40・PQ-03、`target/src/queue.ts` の cancel・`#pump`
- 動かしたこと: `work/logic.ts` [3](前の一巡の出力を使った)
- 問題がなかった所: 実装は一時停止中の取消で次を始めず、SPEC-23 を守っている。
- 出た指摘: F-20

### V-21 テストの道具立てが仕様をどう読んでいるか(モデル・乱数の操作列・偽の送り手)
- 見た所: `target/test/model.test.ts`(状態の数え方、pump、classify)、`target/test/helpers/scenario.ts`(STATUSES、操作の種類)、`target/test/helpers/fake.ts`(FakeAttempt は中断や応答の時点で決着する)、`target/test/properties-pq.test.ts` PQ-03・PQ-12、`target/test/ledger-cdef.test.ts` B-33d、`target/test/ledger-gl.test.ts` B-95・B-95b
- 動かしたこと: なし(読んだ)
- 問題がなかった所: モデルの pump・待ち時間(`min(250×2^(n−1), 10000)`)・2xx / 408・425・429・5xx の分類は、SPEC と実装の両方に合っている。乱数の操作列には「add して同じ同期区間で cancel」がある(第 9 節 #3 のとおり)。第 9 節 #3 の「10 個の誤りをすべて見つける」は、ミューテーションの中身が渡されていないので確かめられなかった。
- 出た指摘: F-21(あわせて、F-03・F-17 がテストで見つからなかった理由として、偽の送り手が「決着した要求は終わっている」ことを前提にしている点を確かめた)

### V-22 async のリスナー(SPEC-50「リスナーが返した Promise は見ない」)
- 見た所: `spec/SPEC.md` SPEC-50、`target/src/queue.ts` の `#deliver`
- 動かしたこと: `work/async-listener.mjs`(done のリスナーが async で reject する)
- 問題がなかった所: onIdle は解決し、reject は `unhandledRejection` になる。これは SPEC-50 の「見ない」のとおりで、同期で投げた例外(後で uncaughtException になる)と同じように、既定ではプロセスに届く。
- 出た指摘: なし

### 前の記述への補足(判定は変えていない)
- V-06「問題がなかった所」の「同じ name の後の項目は止め…」は、偽の送り手で確かめたものである。本物の通信で早い 2xx が来ると守られないことを、V-17 / F-17 に足した。

---

## 3 巡目(2026-12-18T00:43:13.993Z から)

前の V-01〜V-22 の判定は変えていない。

### V-23 壊れた状態行・ふつうでない状態行(SPEC-22b、SPEC-71)
- 見た所: `spec/SPEC.md` SPEC-22b・71、`target/src/classify.ts`、`target/src/transport.ts` 96–109 行
- 動かしたこと: `work/rawstatus.ts`(node:http のサーバーから、`099`・`000`・`abc`・`1000`・`2000` の状態行を生のバイトで返した)
- 問題がなかった所: `abc`・`1000`・`2000` は Node のパーサーが `HPE_INVALID_STATUS` で弾く。「応答の形が壊れている」(SPEC-22b)として送り直し、retries 1 なら 2 回で failed になり、onIdle も解決する。
- 出た指摘: F-22

### V-24 接続できない送り先(SPEC-22b、SPEC-33、SPEC-39)
- 見た所: `target/src/transport.ts` の 'error'、`target/src/queue.ts` の `#onResult`
- 動かしたこと: `work/refused.ts`(閉じたポートへ、既定の設定で 100 バイトを 1 件)
- 問題がなかった所: 試行は 4 回(各回の progress `0` の時刻は 3, 260, 761, 1762 ms で、待ち時間は約 250・500・1000 ms)。最後は `failed Error ECONNREFUSED` で、onIdle は解決する。接続できなかった試行で、0 より大きい sent は出ない。
- 出た指摘: なし

### V-25 受け取り側の時間切れ(SPEC-32、SPEC-68)
- 見た所: `spec/SPEC.md` SPEC-32・68、`target/src/transport.ts`
- 動かしたこと: `work/processing.ts`(本文を送り終えた後、102 を 100 ms ごとに受け取る)
- 問題がなかった所: 状態行を受け取った後は、試行の時計が止まり、接続の idleTimeout(SPEC-68)に切り替わる(前の一巡の `work/timeout.ts` の slowheaders で、done になることを確かめた)。
- 出た指摘: F-23

### V-26 子プロセスで確かめるテストと、固定の name を使うテストの安定性
- 見た所: `target/test/fixtures/throwing-listener.ts`、`target/test/ledger-gl.test.ts` 490 行付近、`target/test/properties-pq.test.ts` 552 行付近、`target/test/ledger-cdef.test.ts` 144 行・299 行、`target/test/ledger-gl.test.ts` 145 行、`target/test/properties-inv-p.test.ts` 99 行
- 動かしたこと: なし(1 巡目に npm test を 2 回、node --test を 3 回動かしたとき、これらは毎回通っていた)
- 問題がなかった所: 子プロセスは `process.execPath` で .ts を直接動かす。これは、親の node が型除去を使えることを前提にしていて、F-18 と同じ前提である。B-32・B-35・B-58・INV-03 は、固定の name を 1 回だけ使っているので、F-07 のような記録の重なりは起きない。
- 出た指摘: なし
