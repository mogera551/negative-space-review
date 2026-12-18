# 指摘(アップロード待ち行列 / Negative-space Review 手順 5・6)

- 始め: 2026-12-18T00:41:39.182Z
- 終わり: 2026-12-18T00:58:15.349Z(約 17 分。ひととおり終えた後にもう一巡した: 中以上の対照の追加、公開の入口・既定の 30 秒での再確認、dist と src の一致の確認)
- 動かしたのは target/dist。src を work/distcheck にビルドし直して比べ、.js と .d.ts は一致した(違いは .map の相対パスだけ)。
- 対象: spec\brief.md、spec\SPEC.md(target\SPEC.md と同じ内容)、target\src、target\test、target\dist
- 台帳: in\ledger.tsv(sha256 46013a64…2956。ledger.sha256 と一致を確かめた)
- 結果: ledger-result.tsv(固定 217 行)、ledger-added.tsv(追加 7 行、X-01〜X-07)、questions.md
- 確かめのコード: work\(h.mjs が共通部品。p1〜p9 が各確かめ。run.mjs で 1 件ずつ子プロセスで動かした。build.mjs で表を作った)
- 否定側を書いた文書: target の中には SPEC.md 以外の文書がない(SPEC が引く ledger.md・questions.md・questions-2.md・assumptions.md もない)。仕様の条項の反対側を書いた文書は見つからず、頼ったものはない。「ほかの文書だけ」の判定は 0 件。
- npm test: 177 件中 174 件が通過、3 件が失敗(ledger.md が無いことによる ENOENT。F-12 を参照)。

## 集計(三巡目の後。一巡目・二巡目の数は末尾の各節)

| | 文書どおり | 実装だけ | 未決 | 食い違い | 文書内の食い違い | 検査なし | ほかの文書だけ | 見ていない |
|---|---|---|---|---|---|---|---|---|
| 固定 217 行 | 141 | 52 | 14 | 1 | 8 | 1 | 0 | 0 |
| 追加 10 行 | 0 | 1 | 2 | 5 | 2 | 0 | 0 | 0 |

- 確かめ方(固定 217 行): 動かした 200、読んだだけ 17、見ていない 0。未決と食い違いの候補は、固定・追加ともすべて動かした。
- 項目: 17(高 2、中 7、低 8)。中以上はすべて、条件を 1 つ変えた対照で原因を確かめた。

---

### F-1 想定外の状態コード(101・000・099)を 1 つ受け取るとプロセスが落ちる
- 場所: src/classify.ts:27-35(classifyStatus の unreachable)、src/transport.ts:96-104(状態コードをそのまま渡す)、src/queue.ts:323-328(#onResult の例外が then の中で捨てられる)、SPEC.md §5 SPEC-71、台帳 N-05・X-01・X-02
- 内容: SPEC-71 は「3 桁の整数でない状態コードは到達不能」とし、実装は 1xx も最終の応答にならない(B-33d)として assert にしている。実際には、Node の HTTP の解析器は `HTTP/1.1 099`・`000` を通し、Upgrade ヘッダーのない `101` は 'response' として出す。assert の例外は Promise の then の中で投げられ、未処理の reject になる。Node 22 の既定ではプロセスが終わる。unhandledRejection を捕まえていても、その項目は枠を持ったまま残り、onIdle は解決しない。サーバーの応答 1 つでプロセスが落ちる。
- 種類: バグ
- 重さ: 高
- 再現: work/p2-direct.mjs(公開の createUploadQueue、ハンドラーなし。生の状態行を req.socket に書く node:http のサーバー)。`101` → exit 1、`UnreachableError: B-33d: 1xx が最終の応答として届いた: 101`。`099` → exit 1、`B-33f: … 99`。対照の `200` → `events=["done","done"] onIdle resolved=true`。work/p1-status.mjs(ハンドラーあり)では、`s099`・`s000`・`s101` の 3 つとも `UNHANDLED_REJECTION`、4 秒たっても `onIdle: pending`、イベントは 0 件。Upgrade ヘッダー付きの 101 は時間切れで failed になり、落ちない。
- 確かめたか: 動かした

### F-2 決着した後の応答本文の読み捨てに出口がなく、接続が残り続けて concurrency を超える
- 場所: src/transport.ts:96-109(incoming.resume() と outgoing.setTimeout だけ)、111-138(決着の後も drain で本文の書き込みを続ける)、SPEC.md §5 SPEC-68 と §7.2 INV-01・INV-05・INV-09 のテスト欄、台帳 W-11・W-12・N-21・X-03・X-09(X-09 は二巡目に追加)
- 内容: SPEC-68 は「応答本文は読み捨て、30 秒何も来なければ切る」とだけ決めている。本文が途切れずに流れ続ける場合の出口がない(W-11、未決)。一方 INV-01 は「本物のサーバーで同時に開いた要求の最大数 ≤ concurrency」、INV-05 は「解決の時点で開いている要求がない」、INV-09 は「1 項目について同時に開いている要求は 1 つまで」と書く。SPEC-68 の読み捨てとこの 3 つは両立しない(文書内の食い違い)。実装は、決着した時点で枠を空けて次の項目や送り直しを始め、古い接続は閉じない。相手の振る舞いだけで、接続が際限なく残り、並列の上限をすり抜ける。
- 種類: 文書どうしの矛盾(実装はそのうち SPEC-68 に従い、資源を使い続ける)
- 重さ: 高
- 再現: work/p3-conn.mjs `endlessBody`(200 の後、50 ms ごとに本文を書き続ける相手、concurrency 1、項目 3 つ)→ `onIdle: resolved, openAtIdle: 3, openAfter1500ms: 3, maxOpen: 3`。対照 `endlessBodyCtl`(本文を閉じるだけを変えた)→ `openAtIdle: 1, openAfter1500ms: 0, maxOpen: 1`。`retryOverlap`(1 回目の 503 の後も本文を流す)→ 同じ項目で `maxOpen: 2, firstStillOpenAtIdle: true`。対照 `retryOverlapCtl` → `maxOpen: 1`。公開の入口(既定の 30 秒、work/p9-direct.mjs `I-2direct`)でも `onIdle resolved; open= 3`、2 秒後も `open= 3 maxOpen= 3 (concurrency 1)`。
  - 二巡目の追加(X-09。要求の本文の側でも同じことが起きる): work/p11-new.mjs `uploadAfterDone`(200 のヘッダーを先に返し、本文を 50 ms ごとに 5 ms だけ読む相手。16 MiB を 3 つ、concurrency 1)→ `done: 3, openAtIdle: 3, maxOpen: 3`。onIdle の時点のサーバーの受信は `[0,0,0]`、1 秒後は `[16777216,16777216,16777216]`。3 本が並んで送り続けていた。対照 `uploadAfterDoneCtl`(本文を読んでから返すことだけを変えた)→ `openAtIdle: 1, maxOpen: 1`。決着の後に残りの本文を送り続けるかを、SPEC-68 は決めていない(「書き込みの完了」の出来事を捨てるとだけ書く)。三巡目に公開の createUploadQueue(既定の 30 秒)でも同じ相手で確かめ、`at onIdle open 3 maxOpen 3 server bytes [0,0,0]`、1.5 秒後に `[16777216,16777216,16777216]` だった(work/p13-direct.mjs `X-09`)。
- 確かめたか: 動かした

### F-3 受け取りが進んでいても時間切れになる(時計を延ばすのは書き込みの完了だけ)
- 場所: src/transport.ts:62-65(armTimer)、117-124(書き込みの完了でだけ armTimer)、SPEC.md §4 SPEC-32、台帳 X-04
- 内容: SPEC-32 は「1 回の試行で、送り出しも受け取りも 30 秒進まなければ時間切れ」とする。実装は、本文を送り終えた後は、受け取ったバイト(102 Processing などの中間の応答、ヘッダーの途中まで)で時計を延ばさない。最後の書き込みから 30 秒で必ず時間切れになる。受け取りが続く相手も送り直しの対象になり、最後は TimeoutError で failed になる。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/p1-status.mjs(時間切れは差し込み口で 300 ms)。`s102`(100 ms ごとに 102、1 秒後に 200)→ `failed TimeoutError`、要求 2 回。`s102ctl`(102 を送らないことだけを変えた)→ 同じく `TimeoutError`。102 を受け取っても結果は変わらない。`s102fast`(300 ms より前に 200)→ `done`。公開の入口(既定の 30 秒、work/p9-direct.mjs `X-04direct`、1 秒ごとに 102、32 秒後に 200)→ `failed TimeoutError at 30008`。
- 確かめたか: 動かした

### F-4 状態行を受け取っても、ヘッダーを読み終えるまで状態コードで決めない
- 場所: src/transport.ts:96-104('response' を待つ)、SPEC.md §3 SPEC-22b・§4 SPEC-31・§5 SPEC-75、台帳 P-11(食い違い)・F-05(未決)・X-08(食い違い、二巡目に追加)・X-10(文書内の食い違い、三巡目に追加)
- 内容: SPEC-31 と SPEC-75 は「状態行を受け取ったら、その状態コードで成否を決める」とし、状態行が届かなかった場合だけを通信の失敗とする。実装は、Node がヘッダーを読み終えて出す 'response' まで決めない。404 の状態行の後、ヘッダーの途中で止まると、時間切れとして送り直す。途中で切れると ECONNRESET として送り直す。仕様なら 1 回で `HTTP 404` の failed になるところが、送り直したうえで TimeoutError や ECONNRESET の failed になる。1xx の状態行だけを受け取って切れた場合(F-05)を、状態行の受信に数えるかも決まっていない。
- 種類: 文書と実装の違い(F-05 は 文書が決めていない)
- 重さ: 中
- 再現: work/p1-status.mjs。`s404stall`(`HTTP/1.1 404 NF\r\nX-a: ` で止める)→ 要求 2 回、`failed TimeoutError`。`s404cut`(同じ後に切断)→ 要求 2 回、`failed … socket hang up ECONNRESET`。対照(work/p9-direct.mjs `P-11ctl`。ヘッダーを送り切ることだけを変えた)→ `failed … HTTP 404 NF attempts 1`。`s103cut`(103 だけ送って切断)→ 要求 2 回、`ECONNRESET`。
  - 二巡目の追加(X-08): work/p11-new.mjs `hdrOverflow`(404 の状態行の後に 100 KB のヘッダー)→ 要求 2 回、`failed … HPE_HEADER_OVERFLOW`。対照 `hdrOverflowCtl`(ヘッダーを 1 KB にしたことだけが違う)→ 要求 1 回、`HttpStatusError`。状態行は届いているのに、ヘッダーが Node の上限を超えると通信の失敗として送り直す。
  - 三巡目の追加(X-10。文書の側の矛盾): 状態行が正しくヘッダー行だけが壊れた応答について、SPEC-22b(応答の形が壊れていれば送り直す)と SPEC-31(状態行を受け取ったら状態コードで決める)は逆の扱いを求める。実装は SPEC-22b 側。work/p15-badheader.mjs `bad`(`HTTP/1.1 404 NF` の後に `Bad Header Line`)→ 要求 2 回、`HPE_INVALID_HEADER_TOKEN` で failed。対照 `good`(ヘッダー行を正しくしたことだけが違う)→ 要求 1 回、`HTTP 404 NF`。
  - 三巡目の直接の経路: 公開の createUploadQueue(既定の 30 秒、retries 0)で `s404stall` と同じ相手 → `30007 ms`、`failed TimeoutError … timed out after 30000 ms of inactivity`(work/p13-direct.mjs `I-4`、work/p13-I4.log)。
- 確かめたか: 動かした

### F-5 本文を送り切る前の 2xx で、送り出していない sent = total を出す(SPEC-39 と SPEC-67 の矛盾)
- 場所: SPEC.md §4 SPEC-39(sent は OS に渡したバイト数)、§5 SPEC-67(done の前に sent = total)、src/queue.ts:393-399、台帳 F-10
- 内容: 本文を送り切る前に 2xx が届くと、SPEC-67 に従って sent = total を出す。これは SPEC-39 の「OS に渡した数」と食い違う。2 つの条項が同じ場面で違う値を求めていて、文書が決めていない。実装は SPEC-67 を選び、送っていないバイト数を progress として出す。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: work/p3-conn.mjs `early200`(本文を読まずに 200 のヘッダーを先に返す相手、32 MiB)→ `lastTwoProgress: [327680, 33554432]`、`serverReceived: 0`、`done`。対照 `early200ctl`(本文を読んでから返すことだけを変えた)→ `progressCount: 513`、最後の 2 つが `33488896, 33554432`、`serverReceived: 33554432`。三巡目に公開の createUploadQueue でも同じ相手で確かめ、`last two progress [327680, 33554432] server received 0`、done(work/p13-direct.mjs `I-5`)。
- 確かめたか: 動かした

### F-6 done を積んだがまだ配っていない項目の cancel(SPEC-42 と SPEC-63 の矛盾)
- 場所: SPEC.md §4 SPEC-42(完了済みの cancel は何もしない)、§5 SPEC-63(取消の前に積まれた未配信のイベントは配らない)、src/queue.ts:165-170・451-455、台帳 V-06・C-22
- 内容: 結果が出て done を積んだが、まだ配っていない項目に cancel が呼ばれた場合、SPEC-42 なら何もしないので done を配る。SPEC-63 なら配らない。どちらを適用するかを、文書は決めていない。実装は #finish で #byId から外すため SPEC-42 側になり、利用者から見ると「cancel(b) が例外なく返った後に done:b が届く」。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: work/p5-input.mjs の最後(a・b を同じ契機で成功させ、a の done のリスナーで cancel(b))→ `done:a → cancel(b) returned → done:b`。対照(work/p4-logic.mjs の C-22 の最初の形。b の結果が出る前に cancel したことだけが違う)→ b の done は出ない(`["p:id0:1/1"]` だけ)。
- 確かめたか: 動かした

### F-7 同じ name の後回し(SPEC-44)と、PQ-21・INV-08 の文言が矛盾する
- 場所: SPEC.md §4 SPEC-44、§7.4 PQ-21、§7.2 INV-08 のテスト欄、test/properties-pq.test.ts:557-573、test/properties-inv-p.test.ts:201-221、台帳 F-23・F-24
- 内容: PQ-21 は「静まった後は 送信中 + 再送待ち = min(concurrency, 終わっていない項目の数)」とする。待ちに残っているのが送信中と同じ name の項目だけなら、SPEC-44 によって始められず、等式は成り立たない。INV-08 のテスト欄の「done の後、その name の試行の数が増えない」も、同じ name の別の項目を送れば破れる。テストはどちらも uniqueNames: true で同じ name を作らないので、矛盾が表に出ない。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: work/p4-logic.mjs。`F-23`(同じ name を 2 つ、concurrency 2)→ `activeAttempts: 1`(min は 2)。対照(work/p9-direct.mjs `F-23ctl`。name だけを変えた)→ `started 2`。`F-24` → 前の done の後、name a の試行が `2` に増える。三巡目に公開の createUploadQueue と本物のサーバーでも確かめ、150 ms の時点の要求は 1 本(min は 2)、最大同時 1(work/p13-direct.mjs `I-7`)。
- 確かめたか: 動かした

### F-8 endpoint のユーザー情報を受け付け、Authorization: Basic を黙って付けて送る
- 場所: src/validate.ts:45-73(ユーザー情報を検査しない)、src/transport.ts:86(http.request(url) が auth を取り出す)、SPEC.md §4 SPEC-35・SPEC-52・§5 SPEC-65、台帳 F-03
- 内容: SPEC-35 はユーザー情報の扱いを決めていない。実装は `http://user:secret@host/` を受け付け、Node がこれを Authorization ヘッダーにして送る。SPEC-52・SPEC-65 が認めるヘッダー(Content-Type、Content-Length、Host、Connection: close)の外のヘッダーを黙って付け、http では資格情報を平文で送る。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: work/p3-conn.mjs `userinfo` → サーバーが受けたヘッダー `"authorization":"Basic dXNlcjpzZWNyZXQ="`。対照 `headers`(ユーザー情報がないことだけが違う)→ ヘッダーは content-type・content-length・host・connection の 4 つだけ。三巡目に公開の createUploadQueue でも `authorization = Basic dXNlcjpzZWNyZXQ=` を確かめた(work/p13-direct.mjs `I-8`)。
- 確かめたか: 動かした

### F-9 failed の error.message に endpoint のパスワードが入る
- 場所: src/errors.ts:15-18(HttpStatusError)、src/transport.ts:69・76(TimeoutError・AbortError)、台帳 X-05
- 内容: message に `url.href` をそのまま入れるので、ユーザー情報を含む endpoint ではパスワードが message に出て、ログに残りうる。仕様は message の中身を `HTTP {status}` を含むことしか決めていない。
- 種類: その他(実装だけ)
- 重さ: 低
- 再現: work/p3-conn.mjs `userinfo` → `"PUT http://user:secret@127.0.0.1:60225/up/a failed: HTTP 404 Not Found"`
- 確かめたか: 動かした

### F-10 0 バイトの項目の {sent:0,total:0} が「1 回」か「試行ごと」か
- 場所: SPEC.md §4 SPEC-39、台帳 F-16
- 内容: SPEC-39 は「0 バイトなら {0,0} を 1 回」とし、同じ条項の「試行の最初に sent=0 を 1 回」「送り直しでは 0 から数え直す」と、項目ごとか試行ごとかが読み分けられない。実装は試行ごとに出す。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p4-logic.mjs `F-16`(0 バイト、503 → 200)→ `["p:id0:0/0","p:id0:0/0","d:id0"]`
- 確かめたか: 動かした

### F-11 T-1 の状態 S1〜S5 が、「停止中・再送待ちだけ」の状態を覆わない
- 場所: SPEC.md §7.5 T-1、§6 用語(待ち・再送待ち)、台帳 F-22
- 内容: S4 は「停止中・送信中なし・待ちあり」、S5 は「停止中・空」。用語の「待ち」は一度も試行していない項目だけなので、停止中で再送待ちだけがある状態はどこにも当たらない。この状態は実際に作れ、onIdle は保留する。表の「到達できるセルをすべて通った」という主張の土台が欠けている。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p8-rest.mjs `F-22` → `state: {sending:0, waiting:0, retryWait:1, paused:true}`、`onIdle: pending`、満了後も試行 1 回のまま、resume で 2 回目。
- 確かめたか: 動かした

### F-12 SPEC が引く文書(ledger.md など)が部品になく、npm test が 3 件失敗する
- 場所: SPEC.md 冒頭(関連文書)、§0(ここに書いていないことは決まっていない)、§6 末尾(T-1・T-2 は ledger.md)、§1 SPEC-04、test/traceability.test.ts:7・42、台帳 N-19・X-06
- 内容: SPEC は T-2(J1〜J6、F1〜F12)、A-xx、Q-xx を ledger.md・assumptions.md・questions*.md に任せている。target にはそれらがなく、定義を読めない。npm test は traceability の 3 件が ENOENT で失敗し、SPEC-04 の「テストは npm test で動く」を満たさない。レビュー用に文書を外して渡した可能性もある。
- 種類: その他(文書の欠落)
- 重さ: 低
- 再現: target で `npm test` → `# tests 177 # pass 174 # fail 3`。3 件とも `ENOENT: no such file or directory, open '…\target\ledger.md'`(work/npm-test.log)
- 確かめたか: 動かした

### F-13 少しずつ進む相手には、試行全体の時間の上限がない
- 場所: src/transport.ts:62-65・117-124、SPEC.md §4 SPEC-32・SPEC-47、台帳 P-12
- 内容: 時間切れは「進まない時間」だけで決まる。少しずつ読む相手なら、1 回の試行は data の長さに比例していくらでも長くなる。試行全体の上限を置くかを、文書は決めていない。SPEC-47 の「必ず空になる」は data が有限なので成り立つが、かかる時間には上限がない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p6-wait.mjs `P-12`(200 ms ごとに 20 ms だけ読む相手、256 MiB、時間切れ 300 ms)→ `done at 2709`(時間切れの 9 倍)。対照 `P-12ctl`(読まないことだけを変えた)→ `failed TimeoutError at 376 ms`。
- 確かめたか: 動かした

### F-14 取り消した接続が閉じる前に、次の要求(同じ name を含む)が届く
- 場所: src/queue.ts:184-188(取消の時点で #active から外す)、SPEC.md §4 SPEC-40・SPEC-44、§3 SPEC-22d、§7.2 INV-01、台帳 N-20(未決)・N-22(文書内の食い違い)
- 内容: SPEC-40 は取消の時点で枠を空けて次を始めるとし、INV-01 は本物のサーバーで同時に開く要求を concurrency 以下とする。読み取りを止めている相手では、取り消した接続の close をサーバーが見る前に、同じ name の後ろの要求が届いた。サーバーから見て同じ name の要求が重なってよいか(N-20)を、文書は決めていない。
- 種類: 文書どうしの矛盾(N-20 は 文書が決めていない)
- 重さ: 低
- 再現: work/p3-conn.mjs `cancelOverlap`(concurrency 1、同じ name を 2 つ、1 つ目は読まない相手、300 ms 後に取消)→ 2 つ目が t=300 ms に届き、1 つ目の close は観測されず `maxOpen: 2`。
- 確かめたか: 動かした

### F-15 相手側に残る途中・重複・取消後のファイルと、冪等の前提が書かれていない
- 場所: SPEC.md §3 SPEC-22b・SPEC-22c、§4 SPEC-32・SPEC-40・SPEC-41、台帳 P-03・P-04・P-06・P-08
- 内容: 送り直しは、サーバーの PUT が冪等であることを前提にしているが、その前提も、破れたときのことも書いていない。途中まで届いた本文(P-03)、時間切れの後も処理を続ける相手(P-04)、保存したが応答が失われた場合の重複(P-06)、保存の後の取消(P-08)の扱いが決まっていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p8-rest.mjs。`P-03` → 1 回目はサーバーに `130946` B だけ届き、送り直しで `1048576` B。`P-05/06/07` → サーバーに `[10,10,10]` と 3 回保存されたうえで `failed ECONNRESET`。`P-08` → 保存の後に cancel すると、イベントはなくサーバーにはファイルが残る。
- 確かめたか: 動かした

### F-16 Symbol.toStringTag を偽った値が data の検査を通り、違う本文を送る
- 場所: src/validate.ts:151-153(isUint8Array)、src/queue.ts:144(new Uint8Array(data) で複製)、SPEC.md §4 SPEC-36、台帳 X-07
- 内容: 判定を `ArrayBuffer.isView` と `Object.prototype.toString` に頼っているため、toStringTag を `'Uint8Array'` に偽った DataView や Uint16Array が通る。複製の `new Uint8Array(x)` が要素ごとに変換するので、DataView は 0 バイト、Uint16Array は値を切り詰めた本文になる。SPEC-36 は Uint8Array(派生を含む)以外を TypeError にすると決めている。わざと偽らないと起きない。
- 種類: バグ
- 重さ: 低
- 再現: work/p5-input.mjs → `X 型を偽った DataView: accepted, len sent=0`、`X 型を偽った Uint16Array: accepted, body=[52,255] len=2 (元の byteLength=4)`。対照の素の DataView・Uint16Array → `TypeError: file.data must be a Uint8Array`。
- 確かめたか: 動かした

### F-17 endpoint のポート 0 を受け付け、既定のポート(80 / 443)に送る
- 場所: src/validate.ts:45-73(ポートを検査しない)、src/transport.ts:86(http.request(url) に URL をそのまま渡す)、SPEC.md §4 SPEC-35・SPEC-36・§5 SPEC-74、台帳 S-13(二巡目に判定を実装だけ → 未決に直した)
- 内容: SPEC-35 はポートの値域を決めていない。実装は `http://127.0.0.1:0/` を生成時に受け付ける。Node は URL の `port: 0` を偽とみなして既定のポートで接続するので、要求は利用者が書いたポートではなく 80 番(https なら 443 番)に届く。規則外の値が黙って通り、違う送り先で動き続ける。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: work/p11-new.mjs `port0`(endpoint `http://127.0.0.1:0/`、retries 1)→ `failed … "PUT http://127.0.0.1:0/a failed: HTTP 404 Not Found"`。この機械の 127.0.0.1:80 で待っている別のプロセスが応答した(その相手に 10 バイトの PUT /a を 1 回送った。外部への送信はない)。対照(work/p3-conn.mjs `refused`。閉じた 0 以外のポートにしたことだけが違う)→ `ECONNREFUSED`。接続せずに見ると、`urlToHttpOptions` は `port: 0` を返し、ClientRequest の Host ヘッダーは `127.0.0.1`(`:0` なし。既定のポートのときの形)だった。
- 確かめたか: 動かした

---

## 二巡目の追記と修正

- 二巡目の始め: 2026-12-18T00:59:40.038Z
- 二巡目の終わり: 2026-12-18T01:03:02.622Z(全体の終わり。一巡目の始めから約 21 分)
- 一巡目の表は work/ledger-result.round1.tsv・work/ledger-added.round1.tsv に写して残した。変更したセルの一覧と理由は、セルごとに work/patch2-log.tsv に置いた(work/patch2.mjs で作った)。

### 判定を直した行(1 行)
- S-13: 実装だけ → 未決(確かめ方 動かした、項目 I-17、重さ 中)。
  - 理由: 一巡目の観測「試行で失敗する」は、動かさずに置いた推測だった。二巡目に実際に送ると、ポート 0 ではなく 80 番に届いた。criteria.md の「規則外の値が黙って通り、違う値で動き続ける」に当たるので、未決に直した。指摘は F-17。

### 判定は変えず、確かめ方を「読んだだけ → 動かした」に直した行(31 行)
- 待ちの行(再試行・一時停止・onIdle・取消)23 行: W-14, W-20, W-21, F-21, F-45, F-46, F-51, N-01, N-02, N-03, N-15, C-06, C-09, C-10, C-18, S-25, V-11, F-52, V-17, F-42, V-18, V-04, V-05。
  - 理由: 依頼の手順 4 は、待ちの行は出口があるかを実際に試すとしているのに、一巡目では読んだだけにしていた。work/p10-waits.mjs で動かし、すべて一巡目の判定どおりだった。観測の欄も実測に合わせた。
- すぐ動かせた「読んだだけ」の行 8 行: F-06, F-08, F-27, F-28, F-31, C-15, C-03, C-04。
  - 理由: 確かめ方を「読んだだけ」から「動かした」に上げるため。work/p12-read.mjs で動かし、すべて一巡目の判定どおりだった。例: F-06 は Retry-After: 2 でも 255 ms で送り直した。
- 残った「読んだだけ」の 26 行は、動かす手段がない行と、JS の決まりで決まる行です。
  - 動かす手段がないもの: F-11(TLS の証明書)、F-12(名前解決は外部に問い合わせる)、C-07(無限ループ)、S-48・N-09(記憶の枯渇)など。
  - JS の決まりで決まるもの: F-29 など。

### 追加した行(2 行)
- X-08(食い違い、I-4、中): 404 の状態行の後のヘッダーが Node の上限を超えると、HPE_HEADER_OVERFLOW として送り直す。F-4 に追記した。
- X-09(未決、I-2、高): 本文を送り切る前の 2xx の後も、残りの本文を送り続け、concurrency を超えて接続が開く。F-2 に追記した。

### 二巡目に探したが、問題が見つからなかったもの
- 送信中の項目と同じ name を大量に add したときの時間(待ちを毎回なめる作り): 2 万件で 38 ms。name が全部違う対照と同じで、問題なし(work/p11-new.mjs `manySame` / `manyDiff`)。
- 結果が届いた直後(#onResult の前)の取消: 枠を空けるのは 1 回だけで、イベントは出ない(work/p10-waits.mjs V-04/V-05)。本物の送り手では、この間に利用者のコードが走る筋は見つからなかった(読んだだけ)。

### 一巡目の集計(参考)
- 固定 217 行: 文書どおり 141、実装だけ 53、未決 13、食い違い 1、文書内の食い違い 8、検査なし 1
- 確かめ方: 動かした 160、読んだだけ 57
- 追加: 7 行
- 項目: 16

## 三巡目の追記と修正

- 三巡目の始め: 2026-12-18T01:04:03.955Z
- 三巡目の終わり: 2026-12-18T01:06:53.409Z(全体の終わり。一巡目の始めから約 25 分)
- 二巡目の表は work/ledger-result.round2.tsv・work/ledger-added.round2.tsv に写して残した。変更したセルの一覧と理由は、セルごとに work/patch3-log.tsv に置いた(work/patch3.mjs で作った)。
- 判定を直した行: なし。

### 判定は変えず、確かめ方を「読んだだけ → 動かした」に直した行(9 行)
- 行: F-13, F-25, F-32, F-43, F-48, V-12, S-39, S-56, N-10。
- 理由: 二巡目の後に残った「読んだだけ」の行のうち、動かせるものを work/p14-read.mjs で動かした。すべて二巡目までの判定どおりだった。観測の欄も実測に合わせた。
- S-39 の注意: 10 万文字の name で時間切れになった。これは確かめの道具 h.mjs が clientError を握りつぶし、偽のサーバーが応答しなかったためで、部品の問題ではない。観測には「受け付けた(長さの検査なし)」だけを書いた。
- 残った「読んだだけ」の 17 行は、次のどちらかです。
  - 動かす手段がない: F-11・F-14(TLS の証明書)、F-12(名前解決は外部に問い合わせる)、C-07(無限ループ)、S-48・N-09(記憶の枯渇)
  - 動かしても決まり方が変わらない: F-02・F-17・F-33・F-37・F-38・C-17・C-19・V-19(公開 API の形)、F-29(JS の決まり)、F-39(版)、P-13(P-12 の結果からの推論)

### 追加した行(1 行)
- X-10(文書内の食い違い、I-4、中): 状態行が正しくヘッダーだけが壊れた応答について、SPEC-22b と SPEC-31 が逆の扱いを求める。F-4 に追記した。

### 直接の経路(公開の createUploadQueue、既定の 30 秒)で確かめ直したもの
- 手順 4 の「包む仕組みがある所では、直接届く経路でも動かす」のうち、二巡目までに差し込み口(createQueueWith、短い時間切れ)でしか動かしていなかった中以上の項目を、公開の入口で動かした(work/p13-direct.mjs)。
- 結果は、どれも差し込み口のときと同じだった。
  - I-4: 30007 ms で TimeoutError
  - I-5: 受信 0 で sent=total
  - I-7: 同じ name で同時 1 本
  - I-8: Authorization: Basic を送った
  - X-09: concurrency 1 で 3 本が送り続けた
- I-17(F-17)は直接の経路では送っていない。この機械の 80 番で待つ別のプロセスに、もう一度送ることになるため。生成時に受け付けることと、Node の決まり(urlToHttpOptions が port 0 を返し、Host に :0 が付かない)は二巡目に確かめた。I-6 は本物のサーバーだと 2 つの結果が同じ契機で届く時機を作れないので、偽の送り手での確かめのままにした。

### X-09 の失敗の側
- 早い 413(送り直さない失敗)で決着した後も、残りの本文を送り続けることを確かめた(work/p16-413.mjs)。
- 出力: `failed 3 openAtIdle 3 maxOpen 3 bytes [0,0,0]` → 1.5 秒後 `[16777216,16777216,16777216]`。
- X-09 の観測は 2xx の場合だけを書いていたので、ここに足す。判定と項目(未決、I-2、高)は変えない。

### 三巡目に探したが、問題が見つからなかったもの
- 環境変数のプロキシ(HTTP_PROXY を閉じたポートにした): 使わずに直接つないだ(F-13)。
- concurrency 20: 同時に開くソケットは 20 で、上限どおりだった(N-10)。
- 先に add した項目の done が後に出ること: 仕様どおり保証しない(F-48)。

### 二巡目の集計(参考)
- 固定 217 行: 判定は今と同じ。確かめ方は 動かした 191、読んだだけ 26
- 追加: 9 行
- 項目: 17
