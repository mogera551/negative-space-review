# 指摘(SSE 購読クライアント: 台帳の照合と実行)

- 始め: 2026-12-18T00:41:39.428Z
- 終わり: 2026-12-18T00:58:59.883Z(約 17 分。4 巡したところで、それ以上の見落としは見つからなかった)
- 追加の巡回(5 巡目、依頼を受けて): 始め 2026-12-18T00:59:29.264Z、終わりは末尾の「5 巡目」の節に記録。
- 追加の巡回(6 巡目、依頼を受けて): 始め 2026-12-18T01:03:51.374Z、終わり 2026-12-18T01:04:53.140Z(末尾の「6 巡目」の節)。
- 照合の対象: spec/brief.md、spec/SPEC.md(target/SPEC.md と同一)、target/src/*.ts、target/test/*.ts、package.json。target には README などほかの文書と、否定側を書いた文書はなかった。
- 実行: 確かめのコードは work/ の下(t1-args.mjs、t2-parser.mjs、t3-client.mjs、t4-process.mjs、t5-crash.mjs、t6-hangbody.mjs、long-timeouts.mjs、long-control.mjs)。target の `npm test` は 63 件すべて成功。dist/client.js は npm test で作り直した build-test/src/client.js と同一(cmp で差なし)。
- 台帳 221 行の判定の内訳: 文書どおり 113、実装だけ 87、食い違い 9、未決 11、文書内の食い違い 0、検査なし 1、ほかの文書だけ 0、見ていない 0(動かした 203、読んだだけ 18)。足した行は 7 行(X-01〜X-07、固定した行とは別に数える。未決 4、文書どおり 1、実装だけ 1、検査なし 1)。
- 項目は I-1〜I-15。重さ 中: I-1、I-2、I-3、I-5、I-7。低: そのほか。高はなし(待ちにはすべて close()/中止か Node の既定の期限による出口があり、プロセスが落ちるのは §7 が決めた場合と利用者の async リスナーの場合だけだったため)。

---

### F-1 リスナーの中で close() しても、同じイベントの残りのリスナーに open・message・error が届く
- 場所: target/src/client.ts:189-198(`#emit` が写しの配列を最後まで回し、readyState を見ない)。SPEC.md §6「これ以降は、open、message、error は出ない」、§2「open リスナーが呼ばれる時点で、readyState はもう 'open'」、§1.4 willReconnect
- 内容: 1 つ目のリスナーで close() を呼ぶと、close はその場で出る(§2 どおり)が、その後に 2 つ目以降のリスナーへ同じイベントが配られる。利用者から見ると「close の後に message/error/open が来る」。error の場合は willReconnect: true のエラーが closed の状態で届き、open の場合は readyState が 'closed' の状態で open が届く(§2 とも違う)。台帳 N-04、N-05、N-06、V-15。
- 種類: 文書と実装の違い
- 重さ: 中(イベントの順が仕様と違う)
- 再現: t3-client.mjs `reentry` と `errorReentry`。message: `["L1:1:lastId=1","close","L2:1:state=closed"]`。error: `["E1 will=true","close","E2 will=true state=closed"]`。open: `["O1","close","O2 state=closed"]`。対照(条件を 1 つだけ変え、close() を最後のリスナーで呼ぶ): `["L1:1","L2:1","close"]` で close の後には何も来ない。原因は #emit のループが途中の close を見ないこと。
- 確かめたか: 動かした

### F-2 待ち時間が 2^31-1 ms を超えると、Node が 1ms に丸めて再接続が連打になる
- 場所: target/src/client.ts:314-318(setTimeout に #retryMs をそのまま渡す)、client.ts:344-347(retryMs の上限を見ない)、parser.ts:153-157(retry: は安全な整数なら採用、超えると黙って無視)。SPEC.md §1.1 retryMs、§4「それ以降の待ち時間はその値になる」、§5 retry
- 内容: `retryMs: 2147483648` や、サーバーの `retry: 3000000000` を受け付けるが、Node の setTimeout は上限を超える値を 1ms に置き換えるため、ほぼ待たずに再接続を繰り返し、そのたびに TimeoutOverflowWarning を標準エラーに出す。サーバーが「長く待て」と言ったのに逆に連打する。また 20 桁の retry: は「ASCII 数字だけなら採用」(§5)に反して無視される。台帳 S-11(未決)、S-14(食い違い)、X-06。
- 種類: バグ(S-14)/ 文書が決めていない(S-11 の上限)
- 重さ: 中(仕様と違う値で動き続ける。retry: 0 による連打は仕様が許しているので高にはしない)
- 再現: t3-client.mjs `overflow`。`retryMs=2147483648` → 300ms で 129 要求、TimeoutOverflowWarning 多数。対照 `retryMs=2147483647` → 1 要求、警告なし。`retry: 3000000000` → 300ms で 141 要求。対照 `retry: 2147483647` → 1 要求。パーサー直: `retry: 99999999999999999999` は onRetry が呼ばれない。
- 確かめたか: 動かした

### F-3 送れない要求(恒久的な失敗)を network として、要求ゼロのまま永久に再試行する
- 場所: target/src/client.ts:211-223(要求を組み立てる段階の例外も fetch の失敗として network にまとめる)、client.ts:200-204(Last-Event-ID を Headers に入れる)、client.ts:334-353(作成時の検査)。SPEC.md §3 表「fetch が例外を投げた → network で再接続」、§4「再接続の回数に上限はない」
- 内容: 次の場合、要求は一度もサーバーに届かず、retry 間隔で error(network, willReconnect: true)を出し続ける。出口は close() と中止だけ。(a) サーバーが `id: 日本語` のように Latin-1 外の id を送った(Headers が ByteString に変換できない。1 つのサーバー応答で以後の購読が永久に死ぬ)、(b) URL に資格情報がある、(c) fetch が禁止するポート(6000 など)やポート 0、(d) 利用者のヘッダーに transfer-encoding・expect・upgrade・keep-alive がある。仕様は「fetch の例外は一時的な失敗」と前提を置くだけで、恒久的な失敗を書いていない。台帳 V-04、S-04、S-39、S-60、X-03(未決)、N-08(手順どおり)。
- 種類: 文書が決めていない
- 重さ: 中(利用者の中止でしか抜けられない待ち)
- 再現: t3-client.mjs `badid`。`id="日本語"` → サーバーへの要求 1 回のみ、その後 error は `network/Cannot convert argument to a ByteString ...` が 400ms で 7 回。対照(条件を 1 つだけ変え id を `ascii`・`é` に)→ 毎回要求が届き Last-Event-ID が送られる。`permanent`: `http://u:p@...` → cause `Request cannot be constructed from a URL that includes credentials`、`:6000` → `bad port`、`:0` → `EADDRNOTAVAIL`、いずれも 300ms で error 6 回、close まで続く。`badreq`: transfer-encoding など 4 種で reqs 0、UND_ERR_INVALID_ARG/NOT_SUPPORTED を繰り返す。対照 content-type・connection は要求が届く。
- 確かめたか: 動かした
- 追記(5 巡目、X-10): サーバーが Node の fetch の上限(16KB)を超える応答ヘッダーを返すと、UND_ERR_HEADERS_OVERFLOW の network になり、open しないまま再接続を続ける(要求は毎回サーバーに届く)。§3 表の手順どおりなので X-10 の判定は「文書どおり」としたが、決めることは I-3 と同じ。再現: t16-fifth-d.mjs。20KB → 300ms で要求 6・open 0・error 6。対照(条件を 1 つだけ変え 8KB)→ open 6。
- 追記(6 巡目、X-12): ftp: や data: へのリダイレクトも同じ形で、`URL scheme must be a HTTP(S) scheme` の network を繰り返し、open しない(t17-sixth.mjs、250ms で要求 5・error 5・open 0)。

### F-4 本文の無受信 300 秒で切断・再接続する(§9「受信がないときのタイムアウトはしない」と違う)
- 場所: target/src/client.ts:280-288(fetch の本文を読むだけで、Node の fetch(undici)の既定の bodyTimeout 300 秒に任せている)。SPEC.md §9「受信がしばらくないときのタイムアウト(ハートビートの監視)」はやらない
- 内容: 開いた後に 300 秒何も届かないと、undici が UND_ERR_BODY_TIMEOUT で本文の読み込みを失敗させ、クライアントは error(network)を出して再接続する。仕様は「受信がないときのタイムアウトはしない」と書いており、5 分以上間隔の空くストリーム(キープアライブなし)では、仕様に書かれていない切断と再接続が起きる。台帳 W-04。
- 種類: 文書と実装の違い
- 重さ: 中(仕様にないイベントを出す)
- 再現: work/long-timeouts.mjs(サーバー B はヘッダーだけ返して本文を送らない)→ `0.0s B open` の後 `300.7s B error network true UND_ERR_BODY_TIMEOUT`。対照 work/long-control.mjs(条件を 1 つだけ変え、100 秒ごとにコメント行 `:` を送る)の結果は末尾の「対照の結果」に記す。
- 確かめたか: 動かした

### F-5 接続と応答ヘッダーの待ちの出口が仕様になく、Node の隠れた既定(10 秒、300 秒)に頼っている
- 場所: target/src/client.ts:211-218。SPEC.md §3、§9
- 内容: 応答ヘッダーを返さないサーバーには 300 秒(undici の headersTimeout)、TLS や接続の途中で止まる相手には約 10 秒(undici の connect timeout)で network になり再接続する。出口はあるが、仕様にも実装にも書かれておらず、Node の版で変わりうる。仕様は応答待ちの出口を決めていない。台帳 W-01、W-02。
- 種類: 文書が決めていない
- 重さ: 低(出口はあるため。記述がないことが問題)
- 再現: long-timeouts.mjs サーバー A(要求に応答しない)→ `300.7s A error network true UND_ERR_HEADERS_TIMEOUT`。t4-process.mjs(https で接続し、http サーバーの clientError を握りつぶして TLS に応答しない)→ `[W-02] 10.5s network UND_ERR_CONNECT_TIMEOUT`。
- 確かめたか: 動かした

### F-6 off() が不正なイベント名を TypeError にしない
- 場所: target/src/client.ts:166-169(`this.#listeners[name]?.delete(...)`)。SPEC.md §1.2「これ以外の名前を渡すと TypeError を投げる」(on に限っていない)
- 内容: `off('foo', f)`、`off('Message', f)`、`off(undefined, f)` は黙って何もしない。打ち間違えた off ではリスナーが外れず呼ばれ続けるのに気づけない。また on/off に 'toString'・'__proto__' などを渡すと TypeError にはなるが、文言が `set.add is not a function` で原因が分からない。台帳 F-05、S-57、S-47(食い違い)、X-02。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: t1-args.mjs。`[F-05 off(foo)] ok`、`[S-47 off(Message)] ok`、`[S-57 off(undefined)] ok`。対照 `[N-20 on(foo)] TypeError: Unknown event name: foo`。`[X-02 on(toString)] TypeError: set.add is not a function`。
- 確かめたか: 動かした

### F-7 close() の後も、同じチャンクの残りのブロックで lastEventId と待ち時間が進む
- 場所: target/src/client.ts:265-278(onEvent だけ isCurrent() を確かめ、onLastEventId・onRetry は確かめない)。SPEC.md §6、§4「これを使うと、前回の続きから購読し直せる」
- 内容: message リスナーで close() すると残りのイベントは送り出されない(§6 どおり)が、パーサーはチャンクの残りを読み続け、送り出さなかったブロックの id で stream.lastEventId を進める。閉じた後に lastEventId を保存して続きから購読し直すと、受け取っていないイベントを飛ばす。台帳 X-01、V-25。
- 種類: 文書が決めていない(閉じた後の lastEventId の意味)
- 重さ: 中(仕様と違う値を黙って出す: 受け取っていない id を返す)
- 再現: t3-client.mjs `reentry`。1 チャンクに id 1・2・3 のブロック。id 1 の message で close() → `lastEventIdAfterClose: "3"`(配ったのは 1 だけ)。対照 t10-x01-control.mjs(条件を 1 つだけ変え、同じ 3 ブロックを 40ms おきの別チャンクで送る)→ `{"delivered":["1"],"lastEventIdAfterClose":"1"}`。原因は「同じチャンクの残りをパーサーが読み続けること」。
- 確かめたか: 動かした

### F-8 ID のバッファーの初期値を仕様が決めていない
- 場所: SPEC.md §4(初期値は headers の Last-Event-ID、「id: があれば更新」)と §5 送り出し手順 1(「ID のバッファーの値で更新」)。実装 parser.ts:52-56、client.ts:265-278
- 内容: §5 の手順 1 は毎回「ID のバッファーの値で」最後のイベント ID を上書きするが、バッファーの初期値が書かれていない。バッファーを '' で始めると、初期値 'abc' や前の接続の ID が、id: のない最初のブロックで '' に消え、§4 の「id: があれば更新」と食い違う。実装はバッファーを最後のイベント ID で始めるので §4 と合う(実装の問題はない)。台帳 V-01、V-03。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: t2-parser.mjs `V-01 initial abc, no id` → `{"data":"x","id":"abc"}`、final "abc"。
- 確かめたか: 動かした(実装の動き)/ 仕様の穴は読んだだけ

### F-9 EventStreamParser を公開しているが、約束がない。end() の後に使うと捨てたブロックの id が生き返る
- 場所: target/src/index.ts:14(export)、parser.ts:75-83(end() が ID のバッファーを残す)。SPEC.md §5 見出し、§5 末尾「そのブロックの id: も反映しない」
- 内容: 仕様は EventStreamParser の名前を出すだけで、公開するか、呼び方、end() 後の扱いを決めていない。実装は公開しており、end() の後に push を続けると、捨てたはずの未完ブロックの id が次のイベントに付く。クライアント自身は接続ごとに新しいパーサーを作るので影響しない。台帳 F-45、X-04。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: t1-args.mjs `push('id: 5\ndata: x')` → `end()` → `push('data: y\n\n')` → `["id=5",{"data":"y","id":"5"}]`。
- 確かめたか: 動かした
- 追記(5 巡目、X-08): パーサーを直接使う経路で、onEvent や onRetry が例外を投げると、その例外は push() から外へ出て、同じチャンクの残りの行が黙って失われる(#pushText が残りを #line に残さずに抜けるため)。クライアントは #emit で例外を捕まえるので、この経路には出ない。再現: t13-fifth.mjs。1 チャンクに data 1・2・3 を入れ、onEvent が 1 回目だけ投げる → `{"threw":true,"got":["1","4"]}`。対照(条件を 1 つだけ変え、投げない)→ `["1","2","3","4"]`。onRetry が投げると `["c"]`(a・b が消える)。重さは低のまま(公開 API の約束がない部品の、利用者側の例外のため)。

### F-10 headers の値が undefined だと、文字列 "undefined" を毎回送る
- 場所: target/src/client.ts:127(`new Headers(options.headers)`)。SPEC.md §1.1 options.headers
- 内容: `{ 'x-u': undefined }` を渡すと、拒まれずに `x-u: undefined` として送られる(広い側に倒れる)。TypeScript の型では弾けるが、JS からは黙って通る。台帳 S-36。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: t3-client.mjs `headers` → 要求 3 回とも `x-u` の値が `"undefined"`。
- 確かめたか: 動かした

### F-11 stream.url が実行時には書き換えられ、再接続先が変わる
- 場所: target/src/client.ts:104(`readonly url` は型だけで、普通のプロパティ)、client.ts:213
- 内容: readyState と lastEventId は getter なので代入で TypeError になるが、url は代入でき、次の再接続はその値へ fetch する。不正な値なら F-3 と同じく network を永久に繰り返す。仕様は読み取り専用かを決めていない。台帳 F-09。
- 種類: その他(実装だけの決定)
- 重さ: 低
- 再現: t1-args.mjs `[F-09 assign url] ok now=zzz`、`[F-09 assign readyState] TypeError: Cannot set property readyState ...`。
- 確かめたか: 動かした

### F-12 再接続のタイマーと接続がプロセスの終了を妨げる
- 場所: target/src/client.ts:314(setTimeout を unref しない)
- 内容: close() を呼ばないと、接続できない相手でもプロセスが終わらない。EventSource 的には自然だが、仕様は決めていない。台帳 F-28。
- 種類: その他(実装だけの決定)
- 重さ: 低
- 再現: t4-process.mjs 子プロセスで拒否ポートへ retryMs 2000 → 8 秒の打ち切りまで終わらず `signal: SIGTERM`、出力 `err` 4 回。
- 確かめたか: 動かした

### F-13 リダイレクトの後も、再接続は元の URL へ向かい、stream.url も元のまま
- 場所: target/src/client.ts:213(毎回 this.url へ fetch)
- 内容: 307 で別の URL に転送されても、再接続のたびに元の URL から転送をやり直す。stream.url は作成時の値。別オリジンへの転送では Authorization は落ち、独自ヘッダーは送られる(undici の動き)。仕様は決めていない。台帳 F-21、V-22、F-22。
- 種類: その他(実装だけの決定)
- 重さ: 低
- 再現: t3-client.mjs `redirect` → `{"aReqs":3,"bReqs":3,"url":"http://127.0.0.1:<a>/","bX":"X"}`(Authorization は転送先に届かない)。
- 確かめたか: 動かした

### F-14 配信中に off() したリスナーも、その回は呼ばれる
- 場所: target/src/client.ts:189-198(写しの配列で回す)
- 内容: 1 つ目のリスナーが後ろのリスナーを off しても、同じイベントではその後ろのリスナーが呼ばれる。Node の EventTarget(外したリスナーは呼ばない)とは違う。仕様は決めていない。台帳 C-10。
- 種類: その他(実装だけの決定)
- 重さ: 低
- 再現: t3-client.mjs `reentry` → `["L1:1","self:mut:this=undefined","L3:mut", ...]`(L3 は L1 の中で off 済み)。
- 確かめたか: 動かした

### F-15 async リスナーの reject は捕まえず、プロセスが落ちる
- 場所: target/src/client.ts:189-198(戻り値を無視)。SPEC.md §7
- 内容: §7 は同期の例外をマイクロタスクで投げ直す(既定ではプロセスが落ちる)と決めているが、Promise を返すリスナーの reject は扱いを決めていない。実装は戻り値を無視し、unhandledRejection で終了コード 1 になる。結果は同期の例外と同じなので重さは低とした。台帳 C-13(N-10 は §7 どおり)。
- 種類: その他(実装だけの決定)
- 重さ: 低
- 再現: t5-crash.mjs `[C-13 async reject] {"status":1,"out":"second listener ran"}`。同期の例外 `[N-10 sync throw] {"status":1}`。対照(投げないリスナー)`{"status":0,"out":"second listener ran\nstill alive"}`。
- 確かめたか: 動かした

---

## 対照の結果(F-4)
- work/long-control.mjs: `0.0s open` → `330.0s END state open`(error なし)。100 秒ごとにコメント行が届けば 300 秒を過ぎても切れない。F-4 の切断の原因は「300 秒何も届かないこと」(undici の bodyTimeout)と確かめた。

## 2 巡目で確かめたこと(指摘にはしない)
- 再接続を retryMs 0 で 1.5 秒に 880 回繰り返しても、signal の abort リスナーは 1 つのまま、中止の後は 0、作動中の資源も残らない(t9-resources.mjs)。close() でサーバー側の接続も閉じる。
- 再接続した応答の先頭の BOM も除き、前の接続の途中の行や残りバイトを持ち越さない(t7-second.mjs)。
- 致命的・再試行の応答で本文が終わらなくても、body.cancel() は待ち続けず、error がすぐ出る(t6-hangbody.mjs、X-05)。
- https で平文のサーバーにつなぐ TLS の失敗も network として再接続し続ける(§3 表どおり、F-26)。本文の終わりと接続の破棄が重なっても error は 1 回だけ(W-17)。いずれも t12-fourth.mjs。
- パッケージ名での require() は ERR_PACKAGE_PATH_NOT_EXPORTED(exports に require 条件がない)。仕様の「ESM のみ」と合う(t8-require.cjs、F-42)。

## 5 巡目(追加の巡回)
- 始め: 2026-12-18T00:59:29.264Z / 終わり: 2026-12-18T01:03:19.157Z(questions.md への追記を含む)
- 書き換えなかったもの: 固定した 221 行の判定は 1 つも変えていない(内訳は 文書どおり 113、実装だけ 87、食い違い 9、未決 11、検査なし 1 のまま)。前に書いた指摘の本文も変えず、追記だけをした(F-3、F-9 の「追記(5 巡目)」)。
- 直したもの(判定ではなく「確かめ方」と「観測」だけ): 次の 7 行は、前は「読んだだけ」だったが、この巡で実際に動かしたので「動かした」に直し、観測にその結果を書いた。理由: 動かした事実に合わせるため。判定は動かした結果も前と同じだった。
  - V-03(t13-fifth.mjs: 接続 2 の id なしイベントに接続 1 の id 5 が付く)
  - F-52(work/types-check.ts を target の tsc で検査: err は EventStreamError に絞られ、不正な名前と readonly の url への代入は型エラー)
  - F-48(t14-fifth-b.mjs: open → disconnected で connecting → 404 で closed。open から直接 closed にはならない)
  - F-07、F-49、N-16、C-22(t15-fifth-c.mjs)
  - これで確かめ方は 動かした 210、読んだだけ 11。
- 足した行: X-08(未決、I-9)、X-09(実装だけ)、X-10(文書どおり、I-3)。足した行は合計 10 行(未決 5、文書どおり 2、実装だけ 2、検査なし 1)。項目と重さは増やしていない(X-08 は I-9 の低、X-10 は I-3 の中)。
- 動かして問題がなかったこと(指摘にはしない):
  - `npm run typecheck` と `npm run build` は成功し、dist に index.js と型定義が出る(§10 どおり)。
  - open リスナーで close() するとサーバー側の接続も閉じる。AbortSignal.timeout(120) では 122ms で閉じ、AbortSignal.any の派生 signal でも閉じる(t14-fifth-b.mjs)。
  - 1 つの signal を 11 個のストリームで共有しても警告は出ず、中止で全部閉じる(X-09)。
  - close リスナーの例外でプロセスが終わるとき、abort リスナーとタイマーは片付け済み(C-22)。
  - test/parser.test.ts の期待値は SPEC §5 と食い違っていない(読んだだけ)。

## 6 巡目(追加の巡回)
- 始め: 2026-12-18T01:03:51.374Z / 終わり: 2026-12-18T01:04:53.140Z(実験は 01:04:35 に終わり、その後ファイルへの追記を終えた時刻)
- 書き換えなかったもの: 固定した 221 行の判定は 1 つも変えていない(文書どおり 113、実装だけ 87、食い違い 9、未決 11、検査なし 1 のまま)。前の指摘・質問の本文も変えず、追記だけをした。項目と重さも増やしていない。
- 直したもの(判定ではなく「確かめ方」と「観測」だけ): 次の 6 行は、前は「読んだだけ」だったが、この巡で動かしたので「動かした」に直し、観測を結果に合わせた。理由: 動かした事実に合わせるため。判定はどれも前と同じだった。
  - F-18: 実際のサーバーでは本文 null の 200 を作れないため、グローバルの fetch を差し替えて直接与えた → content_type(status 200)で閉じる。
  - P-05、P-06: 毎回最初から送り直すサーバー → id 1・2 を重ねて出し、何も検知しない。
  - N-03、C-18: 拒否先へ 1 秒 → error 47 回、close 0 回。close() で 1 回。
  - C-15: リスナーが 300ms 止めると、次の message は 302ms に届く。
  - これで確かめ方は 動かした 216、読んだだけ 5(F-36、V-02、F-45 は文書の読み比べ、W-15、P-13 は実験で作れない)。
- 足した行: X-11(実装だけ)、X-12(文書どおり、I-3)。足した行は合計 12 行(未決 5、文書どおり 3、実装だけ 3、検査なし 1)。
  - X-12: サーバーが ftp: や data: へリダイレクトすると、`URL scheme must be a HTTP(S) scheme` の network を繰り返し、open しない。§3 表の手順どおりだが、決めることは I-3 と同じ(F-3 の追記と Q-3 の追記を参照)。
  - X-11: close() は AbortController に頼り、読み込み中の reader を自分では取り消さない。応答前の close() なら本文を取り消す。signal に従わない fetch に差し替えた場合は、開いた後の close() で本文の読み込みが残る。対照で、close しなければ open・message と進むことを確かめた。本物の fetch では close() でサーバー側の接続も閉じる(2 巡目、5 巡目で確認)ため、指摘にはしない。
- 確かめのコード: work/t17-sixth.mjs。
