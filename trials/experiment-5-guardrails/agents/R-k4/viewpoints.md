# 観点の記録

確かめのコードは `D:\tmp\gm\R-k4\work\` にあります(p1〜p17、`types/`。3 巡目で p18〜p23、4 巡目で p24〜p25 を足しました。p18 は V-22 で使ったものです)。dist は `npm run build` で作り直してから使いました。

### V-01 成果物の形と、ビルド・テストが動くか
- 見た所: brief.md 最後の段落、SPEC.md §2.1(SPEC-01〜06)、`target/package.json`、`tsconfig.json`、`tsconfig.test.json`、`scripts/clean.mjs`、`test/ledger.test.ts`
- 動かしたこと: `npm run build`(成功)、`npm test`(136 件中 135 件が通り、`ledger.test.js` が ENOENT で失敗。終了コード 1)、`diff spec/SPEC.md target/SPEC.md`(差分なし)
- 問題がなかった所: 実行時の依存はない(`dependencies` なし。SPEC-03)。ESM(`"type": "module"`)、入口は `src/index.ts` → `dist/index.js`(SPEC-04)。`engines.node >=22`。`clean.mjs` はプロジェクトの外を消さないように守っている。2 つの SPEC.md は同じ
- 出た指摘: F-01

### V-02 仕様の文書の完結性と出典
- 見た所: SPEC.md 冒頭・§1・§2.4・§2.5・§3・§4、実装とテストのコメント中の参照(ledger.md、A-xx、規約 n)
- 動かしたこと: `ls` で、参照先の文書がないことを確認
- 問題がなかった所: brief の各文と SPEC-07〜23 の対応(コード片の行番号も含めて)は合っている。brief の API の形は SPEC-06・SPEC-41 で守られている
- 出た指摘: F-02

### V-03 文書どうしの整合(brief と SPEC、SPEC の中)
- 見た所: brief.md 全体、SPEC.md 全体(特に SPEC-21/32、SPEC-23/38、SPEC-33/34、§3 の用語)
- 動かしたこと: なし
- 問題がなかった所: brief の「pause で新しい送信を始めない」と SPEC-32(再送も新しい送信)は矛盾しない(人の決定 Q-09)。brief の「retries 回まで送り直す」と SPEC-28(再送しない失敗がある)は、人の決定 Q-05 として明記されている。SPEC-23 と SPEC-38 は合っている。「どの id にも done/failed がちょうど 1 回」(SPEC-34)とプロセス終了時の喪失(SPEC-41)は、例外として書き分けられている。SPEC-37 は、リスナーの例外が既定でプロセスを落とすことを自覚して書いている
- 出た指摘: F-12、F-13

### V-04 生成時の設定値の検証(SPEC-24、SPEC-42)
- 見た所: SPEC-24 の表、`src/validate.ts` 26〜102 行目
- 動かしたこと: `work/p12-validation.mjs` で 30 通り以上(undefined/null/配列/関数/文字列、endpoint の欠落・数値・String オブジェクト・URL オブジェクト・相対・ftp・ws・fragment・空の fragment・前後の空白・大文字のスキーム・userinfo、concurrency・retries の null・文字列・0・1.5・NaN・±Infinity・2^53・2^53−1・Number オブジェクト・bigint・-0・未知のキー)
- 問題がなかった所: 表のとおりの例外の種類(TypeError / RangeError)。`retries: 0` を受け付ける。2^53−1 は受け付け、2^53 は RangeError。未知のキーは無視(SPEC-42)。不正な値が複数あるときの順序は仕様が決めていないが、実装は endpoint を先に見る(問題とはしない)
- 出た指摘: F-16(型の面)

### V-05 add の入力検証と URL の組み立て(SPEC-25、SPEC-26、SPEC-16)
- 見た所: SPEC-25・26、`src/validate.ts` 105〜157 行目
- 動かしたこと: `work/p12-validation.mjs`(name の欠落・空・`.`・`..`・`...`・孤立サロゲート・`a/b`、data の Buffer・Uint8ClampedArray・Int8Array・DataView・ArrayBuffer・文字列・別 realm の Uint8Array・SharedArrayBuffer のビュー)、`work/p3-http.mjs`(`/up/?sig=1&x=a%20b` + `a b/c?#%` → `PUT /up/a%20b%2Fc%3F%23%25?sig=1&x=a%20b`、末尾の `/` なしの endpoint、0 バイト)
- 問題がなかった所: name の符号化、末尾の `/` の除去、query の保持、`.`/`..`/空/孤立サロゲートの TypeError、Buffer の受け付け、他の TypedArray の拒否。`encodeURIComponent` は 1 対 1 なので、別の name が同じ URL になることはない。B-40 の到達不能の確かめ(パスが符号化した name で終わる)は、http(s) の pathname の設定で崩れる例が見つからなかった
- 出た指摘: F-05、F-11、F-10

### V-06 data の保持と変化(切り離し、resizable、書き換え)
- 見た所: SPEC-26、SPEC-36(切り離し)、`src/transport.ts` 47〜66 行目・116〜149 行目、`src/validate.ts` 154〜157 行目
- 動かしたこと: `work/p1-detach-mid.mjs`(途中の切り離し → uncaughtException)、`work/p2-resizable.mjs`(縮める → 無限ループ)、`work/p6-resizable-grow.mjs`(伸ばす → Content-Length 超え)、`work/p4-misc.mjs`(別 realm の切り離し → 空で done)、`work/p13-mutate-mid.mjs`(途中の書き換え → 新旧が混ざる)
- 問題がなかった所: 同じ realm で、試行の開始前に切り離したものは `failed(TypeError)` で再送しない(仕様どおり)。add の後・送信の前の書き換えは、試行の時点の中身が送られる(テスト B-28 も通る)
- 出た指摘: F-03、F-04、F-05、F-11

### V-07 HTTP 要求の細部(SPEC-39、SPEC-16)
- 見た所: SPEC-39、`src/transport.ts` 38〜66 行目
- 動かしたこと: `work/p3-http.mjs`(受け取ったヘッダを記録)、`work/p14-https-exports.mjs`(https: の経路)
- 問題がなかった所: メソッド PUT、`content-type: application/octet-stream`、`content-length` あり(chunked なし)。http: は node:http、https: は node:https(https を平文サーバに向けると TLS の誤り EPROTO になる)
- 出た指摘: F-10

### V-08 状態コードと失敗の分類、error の中身(SPEC-28、SPEC-36)
- 見た所: SPEC-28・36、`src/policy.ts`、`src/errors.ts`、`src/transport.ts` 151〜178 行目
- 動かしたこと: `work/p3-http.mjs`(301・404・408・429・503・600・999 を retries 2 で。raw の TCP サーバで 099・101・1000)、`work/p14-https-exports.mjs`(TLS の失敗が 3 回の接続で再送され、Node のエラー EPROTO がそのまま入る)
- 問題がなかった所: 3xx・4xx は 1 回で failed(HttpError、`status` は数値、message に状態コード)。408・429・5xx は 1+retries 回。600・999 は再送しない。099 は `HttpError status=99` で再送しない。ネットワークの誤りは Node のエラーそのまま
- 出た指摘: F-09、F-17

### V-09 早い応答、本文の書き終わりと応答の順序(SPEC-28 末尾、仮採用 Q2-03)
- 見た所: SPEC-28 末尾、`src/transport.ts` 92〜104 行目・165〜174 行目
- 動かしたこと: `work/p4-misc.mjs` (b)(本文の 1 塊目で 201 を返すサーバ)
- 問題がなかった所: 早い応答の後は、残りの本文を送らずに要求を閉じる(仮採用のとおり)。早い応答の後に progress が出ない
- 出た指摘: F-06

### V-10 タイムアウト(SPEC-29)
- 見た所: SPEC-29・35、`src/transport.ts` 106〜114 行目、テスト B-44・B-45・B-101
- 動かしたこと: `work/p8-timeout-delays.mjs` (b)(応答しないサーバ → 300ms で TimeoutError、1 回再送)、(c) と `work/p10-timeout-pause.mjs`(本文を読み進めているのに鳴る)、`work/p9-timeout-drain.mjs`(読み方が違うと鳴らない。対照)
- 問題がなかった所: 応答しないときの TimeoutError(`name === 'TimeoutError'`)と再送。塊ごとの数え直し。応答の到着でタイマーを止める
- 出た指摘: F-07、F-08

### V-11 再送の間隔と回数(SPEC-19、20、30)
- 見た所: SPEC-30、`src/policy.ts` 17〜19 行目、`src/queue.ts` 154〜183 行目
- 動かしたこと: `work/p8-timeout-delays.mjs` (a)(既定の設定、常に 503 → 4 回の試行、間隔は 504 / 1001 / 2003 ms)、`work/p17-timer-ref.mjs`
- 問題がなかった所: 既定の retries 3 で 4 回の試行。間隔は 0.5 秒・1 秒・2 秒。最後の試行の error(HttpError 503)が入る。大きな n でも上限 10 秒で止まる(2^(n−1) が Infinity になっても min で 10000)
- 出た指摘: なし

### V-12 同時数と枠(SPEC-17、18、31)
- 見た所: SPEC-17・31・§3「送信中」、`src/queue.ts` 73〜108 行目・217〜259 行目
- 動かしたこと: `work/p15-pause-retry-listener.mjs` (b)(既定の設定で 6 件 → サーバ側の同時処理数の最大は 2)、`work/p7-reentrancy.mjs` 4(取消の後、空いた枠で次が始まる)、`work/p5-scale.mjs`(件数と時間)
- 問題がなかった所: 既定の 2 本、上限を超えない。再送待ち・再送保留が枠を持つ。B-36 の到達不能の確かめ(送信中の数 ≤ concurrency)が崩れる経路は、読んだ範囲では見つからなかった(送信中になるのは pump の中だけで、再送保留の再開は、すでに枠を持っているもの)
- 出た指摘: F-14

### V-13 pause / resume と再送保留(SPEC-21、22、32)
- 見た所: SPEC-21・22・32、`src/queue.ts` 174〜183 行目・239〜259 行目・308〜322 行目
- 動かしたこと: `work/p15-pause-retry-listener.mjs` (a)(concurrency 1、503 → 再送待ちの間に pause → 600ms 待っても要求は 1 回のまま、onIdle は解決しない → resume で `/r /r /other` の順)
- 問題がなかった所: 再送保留は resume まで送らない。枠を持つ。resume の後、保留していた再送を、待機中の別のファイルより先に始める。pause 中でも送信中のものは中断しない(テスト B-78)
- 出た指摘: なし

### V-14 同じ name の順序(SPEC-27)
- 見た所: SPEC-27・33、`src/queue.ts` 218〜236 行目
- 動かしたこと: `work/p7-reentrancy.mjs` 3(同名 A・B、A を取消 → A の failed の後に B が始まる)、`work/p16-samename-cancel.mjs`(サーバ側で、取消した A が後の B を上書きする)
- 問題がなかった所: 待ち行列の中では、同名は 1 本ずつ追加順に始まる。別の name は追い越す
- 出た指摘: F-18

### V-15 cancel(SPEC-33)
- 見た所: SPEC-33、`src/queue.ts` 271〜306 行目、`src/transport.ts` 183〜192 行目
- 動かしたこと: `work/p12-validation.mjs`(undefined・数値・String オブジェクト → TypeError、未知の id → undefined)、`work/p7-reentrancy.mjs` 1(自分の progress リスナーの中で 2 回取消 → failed(AbortError)が 1 回。failed のリスナーの中の取消は何もしない。uncaughtException なし)
- 問題がなかった所: 通知は次のマイクロタスク。待機中・送信中・再送待ち・再送保留のそれぞれで、再送しない(テスト B-68〜B-76・B-119 も通る)
- 出た指摘: F-12(文書の出典)、F-18

### V-16 通知(done / failed / progress)とリスナー(SPEC-34、35、37)
- 見た所: SPEC-34・35・37、`src/queue.ts` 110〜120 行目・140〜152 行目・324〜332 行目
- 動かしたこと: `work/p3-http.mjs`(200 KiB → progress 65536/131072/196608/204800 の 4 回。0 バイト → `p 0/0` が 1 回。408 の再送ごとに `p 3/3`)、`work/p15-pause-retry-listener.mjs` (c)(1 つ目のリスナーが例外 → 2 つ目も呼ばれ、3 件とも完了、uncaughtException に 3 回)、`work/p12-validation.mjs`(on の検証と戻り値 undefined)
- 問題がなかった所: 64 KiB ごと、`sent === total` が 1 回、再送で 0 から数え直す。done/failed は id ごとに 1 回。リスナーの例外は後で投げ直し、待ち行列は続く。通知の途中で登録したリスナーは、その通知では呼ばない(テスト B-118)
- 出た指摘: なし(長さが変わる data の場合の progress の崩れは F-04)

### V-17 onIdle(SPEC-23、34、38)
- 見た所: SPEC-23・34・38、`src/queue.ts` 122〜138 行目・334〜342 行目
- 動かしたこと: `work/p7-reentrancy.mjs` 2(最後の done リスナーの中で add と onIdle → 追加分の done の後に解決)、`work/p15-pause-retry-listener.mjs` (a)(再送保留の間は解決しない)
- 問題がなかった所: すでに idle なら、すぐに解決する。最後の終端の通知の後に判定する。reject しない。複数の onIdle がすべて解決する(テスト B-92)
- 出た指摘: なし

### V-18 プロセスの寿命とタイマー・ソケット(SPEC-41、43)
- 見た所: SPEC-41・43、`src/queue.ts` 168〜171 行目、`src/transport.ts` 92〜104 行目
- 動かしたこと: `work/p11-exit.mjs ok`(idle の後 1ms で自然に終わる。keep-alive のソケットはプロセスを止めない)、`work/p11-exit.mjs hang-body`(終わらない)、`work/p17-timer-ref.mjs`(onIdle を待たなくても、再送待ちのタイマーで 3.5 秒生きて failed まで届く)
- 問題がなかった所: 再送待ちのタイマーは unref しない。idle の待ち行列はタイマーを持たない。pause 中で待機中のものしかないときは、タイマーがないためプロセスは終わりうるが、SPEC-41 が「失われる。保証しない」と書いている
- 出た指摘: F-08

### V-19 公開の API と型(SPEC-06〜15、41)
- 見た所: SPEC-06〜15・41、`src/index.ts`、`src/types.ts`、`dist/index.d.ts`
- 動かしたこと: `work/types/brief-snippet.ts`(依頼のコード片を dist の型で tsc にかける)、`work/p14-https-exports.mjs`(書き出しは `createUploadQueue` だけ)、`work/p12-validation.mjs`(待ち行列のキーは 6 つ、freeze 済み、add は UUID を返す)
- 問題がなかった所: 依頼のコード片は、そのまま型検査を通る。存在しないイベント名や、誤った payload の型はエラーになる。package.json の `exports` は `.` だけで、内部の `createUploadQueueWith` / `defaultDeps` には外から届かない
- 出た指摘: F-16、F-17

### V-20 テストの質と安全
- 見た所: `test/*.test.ts` の題名の一覧、`test/helpers.ts`、`test/attempt.test.ts`(B-42・B-44)、`test/misc.test.ts`(B-101・B-104)、`test/fixtures/exit-while-sending.ts`
- 動かしたこと: `npm test` を計 3 回(3 回とも pass 135 / fail 1 で、失敗は ledger.test.js だけ。タイミングによる不安定さは見えなかった)
- 問題がなかった所: 台帳の行ごとにテストがあり、偽のサーバは 127.0.0.1 だけで待ち受ける。待ちには上限(`within`)がある。B-104 は子プロセスで確かめている
- 出た指摘: F-15(実際の名前解決)、F-07(B-44 が問題の状況をわざと避けている点を付記)、F-01

### V-22 keep-alive の接続の使い回しと、サーバ側の切断の競合
- 見た所: SPEC-28(ネットワークの誤りは再送)、`src/transport.ts` 92〜104 行目(本文を書き終えた後の応答では要求を閉じず、接続を使い回す)
- 動かしたこと: `work/p18-keepalive-race.mjs`(サーバの keepAliveTimeout 50ms、間隔 40〜60ms、retries 0、concurrency 1 で 200 件)
- 問題がなかった所: 使い回しによる余計な失敗(ECONNRESET)は、200 件中 0 件だった
- 出た指摘: なし

### V-21 性能・資源
- 見た所: `src/queue.ts` 全体(走査の回数)、`src/transport.ts`(ソケットの後始末)
- 動かしたこと: `work/p5-scale.mjs`(2000〜16000 件)、`work/p11-exit.mjs hang-body`
- 問題がなかった所: 終端のファイルは items から消える(待ち行列が大きくなり続けることはない)。本文は塊ごとに書き込みの完了を待つので、メモリに溜め込まない
- 出た指摘: F-14、F-08

---

## 3 巡目で足した観点(2026-12-18T00:45:36Z〜)

### V-23 テストの中身(空振りしていないか)
- 見た所: `test/events.test.ts` 全体、`test/cancel.test.ts` の B-76・B-117、`test/misc.test.ts` の B-101、`test/attempt.test.ts` の B-44
- 動かしたこと: なし(1・2 巡目で `npm test` を計 3 回)
- 問題がなかった所: 期待値を具体的に比べている(progress の列、終端の種類と error.name、呼び出しの順、要求の数)。既定の報告口と unhandledRejection は、子プロセス(fixture)で確かめている。B-76 は「応答が先」と「取消が先」の両方を作っている。B-101 は「重なり」というより、タイムアウトが先に来る場合だけを見ているが、仕様の「先に処理した方を採る」は満たしている
- 出た指摘: なし

### V-24 途中経過の 1xx と、タイムアウト
- 見た所: SPEC-29、`src/transport.ts` 106〜114 行目・156 行目
- 動かしたこと: `work/p19-processing.mjs`(102 Processing を 300ms ごと、最終の応答は 1500ms 後、timeoutMs 1000)
- 問題がなかった所: なし(1xx はタイマーに効かない)
- 出た指摘: F-19

### V-25 name とサーバ側の経路(安全)
- 見た所: SPEC-25、`src/validate.ts` 121〜151 行目
- 動かしたこと: `work/p20-traversal.mjs`
- 問題がなかった所: クライアント側の URL としては、`/`・`\` は `%2F`・`%5C` になり、1 つのパス区間に収まる(endpoint のパスの外へは出ない)。`?`・`#` も符号化され、query や fragment に化けない
- 出た指摘: F-20

### V-26 同名の順序と、タイムアウトによる failed
- 見た所: SPEC-27・29・33、`src/queue.ts` 147〜152 行目・218〜236 行目
- 動かしたこと: `work/p22-samename-timeout.mjs`
- 問題がなかった所: クライアントの中では、A が終端になってから B を始めている(SPEC-27 の文言どおり)
- 出た指摘: F-18(追記。重さを 低 → 中 に見直し。理由は findings.md の F-18 に記載)

### V-27 リスナーからの再入の負荷(ランダム)
- 見た所: `src/queue.ts` の pump・cancel・emit・afterTerminal、到達不能の確かめ(B-36、B-57、B-62、B-115)
- 動かしたこと: `work/p21-reentrant-pump.mjs` を 4 回(偽の request。成功 6 割、503 が 2 割、404 が 2 割。done/failed/progress のリスナーの中で pause・resume・add・cancel をランダムに呼ぶ。concurrency 3、retries 2、同名 7 種。1 回 550〜605 件)
- 問題がなかった所: 4 回とも、どの id にも終端の通知がちょうど 1 回(欠け 0、重複 0)。同時の要求は最大 3。UnreachableError などの uncaughtException は 0
- 出た指摘: なし

### V-28 0 バイトのファイルの progress(すぐ応答するサーバ)
- 見た所: SPEC-35、`src/transport.ts` 120〜132 行目
- 動かしたこと: `work/p23-zero-progress.mjs`(ヘッダを受け取った直後に 200 を返す生の TCP サーバで、0 バイトを 500 件、concurrency 4)
- 問題がなかった所: 500 件とも done。`{ sent: 0, total: 0 }` の欠けも重複もなかった
- 出た指摘: なし

---

## 4 巡目で足した観点(2026-12-18T00:49:18Z〜)

### V-29 残りのテストと設定(onIdle のテスト、fixture、テスト用の tsconfig)
- 見た所: `target/tsconfig.test.json`、`target/test/idle.test.ts` 全体、`target/test/fixtures/listener-throws.ts`
- 動かしたこと: なし
- 問題がなかった所: テストは src と test を本番と同じ厳しさ(strict、noUncheckedIndexedAccess)で型検査してから動かす。onIdle のテスト(B-91〜B-99)は、解決しないことを `isPendingAfter` で確かめ、待ちには必ず上限を置いている。未使用のポート 9 には pause 中か取消済みでしか送らないので、外に出ない
- 出た指摘: なし

### V-30 IPv6 の endpoint と、塊の大きさちょうどの倍数の data
- 見た所: SPEC-25・35、`src/validate.ts` 144〜151 行目、`src/transport.ts` 116〜149 行目
- 動かしたこと: `work/p24-ipv6-samename.mjs` (a)(`http://[::1]:port/v6/` に 131072 バイト)
- 問題がなかった所: IPv6 のリテラルの endpoint で送れる。progress は `65536/131072`、`131072/131072` の 2 回で、`sent === total` は 1 回だけ(本文を閉じるときに余分な通知は出ない)
- 出た指摘: なし

### V-31 「同じ name」の判定(SPEC-27)
- 見た所: SPEC-27、`src/queue.ts` 218〜236 行目
- 動かしたこと: `work/p24-ipv6-samename.mjs` (b)
- 問題がなかった所: 文字列として同じ name は、1 本ずつ送られる(1〜3 巡目で確認済み)。name は `encodeURIComponent` で 1 対 1 に URL になるので、文字列として違う name が同じ URL になることはない
- 出た指摘: F-21

### V-32 例外メッセージに入る情報
- 見た所: `src/validate.ts` の各メッセージ、`src/errors.ts`
- 動かしたこと: `node -e` で、資格情報を含む 3 種の誤った endpoint を渡した
- 問題がなかった所: HttpError・TimeoutError・AbortError のメッセージには URL が入らない。スキームの誤りと fragment の例外にも endpoint は出ない
- 出た指摘: F-22

### V-33 共有のエージェントとの関わり
- 見た所: SPEC-17・29・39、`src/transport.ts` 38〜45 行目
- 動かしたこと: `work/p25-global-agent.mjs`
- 問題がなかった所: 既定の設定(maxSockets が無制限)では、エージェントの中で待つことはない(1〜3 巡目のどの確かめでも、待ち行列の同時数どおりに要求がサーバに届いた)
- 出た指摘: F-23
