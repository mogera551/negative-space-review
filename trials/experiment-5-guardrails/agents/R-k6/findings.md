# 指摘一覧(SSE 購読クライアント sse-stream-client)

- 始めた時刻: 2026-12-18T00:26:16.507Z
- 終えた時刻: 2026-12-18T00:35:40.931Z(約 9.5 分。ひととおり見たあと、もう一巡して F-07 の error の場合を足した)
- 追加の巡回(依頼を受けて、もう一巡): 始め 2026-12-18T00:37:08.421Z、終わり 2026-12-18T00:42:20.945Z(約 5 分。最初からの合計は約 16 分)。F-01〜F-16 の判定は書き換えていない。追加した指摘は F-17〜F-19。
- 3 巡目(依頼を受けて、もう一巡): 始め 2026-12-18T00:43:21.992Z、終わり 2026-12-18T00:46:24.286Z(約 3 分。最初からの合計は約 20 分)。F-01〜F-19 の判定は書き換えていない。追加した指摘は F-20〜F-22(末尾の「3 巡目で見つけたもの」の節)。

対象: spec/brief.md、spec/SPEC.md(target/SPEC.md と同じ内容であることを diff で確認)、target/src/*.ts、target/test/*.ts、package.json、tsconfig*.json。
確かめのコードは work/ の下(p01〜p13、repeat-tests.mjs、types/)。いずれも target/dist を読み込んで動かした(dist は build-test/src と同じ内容であることを確認済み)。
`npm test` は 63 件すべて合格(5 回繰り返しても同じ)。`npm run build`、`npm run typecheck` もエラーなし。

---

### F-01 U+0100 以上の文字を含む id を受け取ると、以後の再接続がずっと失敗する
- 場所: target/src/client.ts 200-204 行(`#buildHeaders` の `headers.set('last-event-id', ...)`)、213-222 行(fetch の try/catch)。SPEC.md 4 章「再接続と Last-Event-ID」
- 内容: `id: イベント1` のように、Latin-1 の範囲を超える文字を含む id を受け取ると、再接続のときに `Headers#set` が「ByteString に変換できない」という `TypeError` を投げる。`#buildHeaders()` は fetch の引数の中で呼ばれており、try の中にあるので、この例外は `network` エラー(`willReconnect: true`)として扱われる。再接続しても毎回同じ失敗をするので、サーバーにリクエストが届かないまま `connecting` が続き、`retryMs` の間隔でずっと `error` を出し続ける。id はサーバーが決めるので、サーバーが日本語などの id を 1 回送るだけで購読が止まる。利用者から見ると、ネットワークの問題に見えて原因が分かりにくい。WHATWG の EventSource は Last-Event-ID を UTF-8 にして送るので、このような id でも再接続できる。SPEC.md は Last-Event-ID の値の符号化を決めていない。
- 種類: バグ
- 重さ: 高
- 再現: work/p01-nonascii-id.mjs cjk。1 回目の応答で `id: イベント1\ndata: a\n\n` を送って終える。500ms 待ったときの結果: `open, message(id:"イベント1"), error(disconnected)` のあと `error network ... TypeError: Cannot convert argument to a ByteString because the character at index 0 has a value of 12452 which is greater than 255.` が約 20 回続いた。`readyState: connecting`、サーバーが受けたリクエストは 1 件だけ。
- 確かめたか: 動かした

### F-02 Latin-1 範囲の文字を含む id が、UTF-8 ではなく 1 バイトずつ Last-Event-ID として送られる
- 場所: target/src/client.ts 202 行。SPEC.md 3 章、4 章(どちらも符号化を決めていない)
- 内容: `id: café` を受け取ると、再接続のときの `Last-Event-ID` が `63 61 66 e9`(Latin-1)で送られる。UTF-8(`63 61 66 c3 a9`)ではない。ストリームは UTF-8 として読んでいるので、サーバーが UTF-8 として読むと、別の id(不正なバイト列)を受け取ることになり、続きから正しく再開できない。WHATWG の EventSource は UTF-8 にして送る。F-01 と同じ所が原因(ヘッダー値を文字列のまま `Headers` に入れている)。SPEC.md も符号化を決めていない。
- 種類: 文書が決めていない(実装は標準と違う動き)
- 重さ: 低
- 再現: work/p01-nonascii-id.mjs latin1。出力 `2nd request Last-Event-ID (latin1 decoded by node): "café" bytes: 636166e9` / `UTF-8 bytes of id would be: 636166c3a9`
- 確かめたか: 動かした

### F-03 retry / retryMs が 2147483647 を超えると、1ms 間隔の再接続ループになる
- 場所: target/src/client.ts 314-318 行(`setTimeout(..., this.#retryMs)`)、344-348 行(`retryMs` の検証)、target/src/parser.ts 153-158 行。SPEC.md 1.1 節、4 章
- 内容: Node の `setTimeout` は 2^31-1ms を超える値を受け取ると `TimeoutOverflowWarning` を出し、1ms に置き換える。サーバーが `retry: 3000000000`(約 35 日)のような大きな値を送ってくると、待ち時間が 1ms になる。サーバーが接続をすぐ閉じる場合は、毎秒数百回の再接続をして、そのたびに警告も出る。「長く待て」という指示が「すぐ再接続」になり、サーバーに負荷を与える。`options.retryMs: 2 ** 31` も検証を通り、同じことが起きる。SPEC.md は `retryMs` について「有限で負でない」ことしか決めておらず、上限の扱い(切り詰める、拒否する)を決めていない。
- 種類: バグ
- 重さ: 高
- 再現: work/p02-retry-overflow.mjs。サーバーは毎回 `retry: 3000000000\n\ndata: x\n\n` を送って終える。初期値は `retryMs: 60000`。出力 `requests in 500ms: 242, errors: 242`、標準エラーに `TimeoutOverflowWarning: 3000000000 does not fit into a 32-bit signed integer. Timeout duration was set to 1.` が出続けた。option 版(`retryMs: 2147483648`)でも `requests in 500ms: 244`。
- 確かめたか: 動かした

### F-04 retry の値が 2^53 を超えると黙って無視される(SPEC.md に書いていない)
- 場所: target/src/parser.ts 154-157 行(`Number.isSafeInteger`)。SPEC.md 5 章「retry: 値が ASCII 数字だけ(1 文字以上)のときに限り、再接続の待ち時間にする」
- 内容: SPEC.md と WHATWG では、ASCII 数字だけの値は待ち時間として採用する。実装は `Number.isSafeInteger` でない値(例: `retry: 99999999999999999999`)を捨てる。SPEC.md にこの条件はない。F-03 とあわせて、大きな値をどう扱うかを SPEC.md で決める必要がある。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: work/p06-parser.mjs の `retry huge` で `[]`(onRetry が呼ばれない)。`retry 2^31` では `[["retry",2147483648]]` が通る(これが F-03 になる)。
- 確かめたか: 動かした

### F-05 何度試しても成功しない fetch の失敗も `network` として扱われ、ずっと再接続する
- 場所: target/src/client.ts 219-222 行、334-353 行(`createEventStream` の検証)。SPEC.md 1.1 節(TypeError の条件)、3 章の表「fetch が例外を投げた → network、再接続」
- 内容: 次の場合は fetch が毎回同じ理由で失敗する。それでも `network`(`willReconnect: true`)として、`retryMs` の間隔でずっと再接続する。
  - 資格情報付きの URL(`http://user:pass@host/`)。SPEC.md 1.1 節の検証は通る(http の絶対 URL なので)が、Node の fetch は `Request cannot be constructed from a URL that includes credentials` で必ず失敗する。
  - undici が受け付けないヘッダー(`Connection: foo`、`Transfer-Encoding`、`Expect`)。`new Headers()` は通るので、作成時の同期 TypeError にならない。
  - リダイレクトの上限を超えた場合(`redirect count exceeded`)。リダイレクトのループは、再接続のたびに約 20 件のリクエストをサーバーに送る。
  
  SPEC.md は fetch の例外をすべて「DNS 失敗、接続拒否など」の一時的な失敗として再接続すると決めており、設定の誤りのような恒久的な失敗を区別していない。利用者は `error` を見ないと気づけない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: work/p04-permanent-fetch-errors.mjs(retryMs 20、400ms)。出力
  - `URL with credentials -> readyState=connecting opened=0 requestsAtServer=0 errors=20 network/true/Request cannot be constructed from a URL that includes credentials`
  - `header Connection: foo -> ... errors=20 network/true/fetch failed <- invalid connection header`
  - `header Transfer-Encoding -> ... invalid transfer-encoding header`、`header Expect -> ... expect header not supported`
  - `redirect loop -> readyState=connecting opened=0 requestsAtServer=315 errors=15 network/true/fetch failed <- redirect count exceeded`
- 確かめたか: 動かした

### F-06 `off()` に知らないイベント名を渡しても TypeError にならない。`on('toString')` などは関係のないメッセージで落ちる
- 場所: target/src/client.ts 158-169 行。SPEC.md 1.2 節「イベント名は open、message、error、close の 4 つ。これ以外の名前を渡すと TypeError を投げる。」
- 内容: SPEC.md は、決められた 4 つ以外の名前で TypeError を投げると書いており、`on` だけに限っていない。実装の `off('foo', f)` は何もせずに戻る。また、リスナーの表をふつうのオブジェクトの添字で引いているので、`on('toString', f)`、`on('__proto__', f)` は「Unknown event name」ではなく `set.add is not a function` で失敗し、`off('toString', f)` は `this[#listeners][name]?.delete is not a function` という TypeError になる。`off('foo')` は投げず、`off('toString')` は投げるので、扱いがそろっていない。型付きで使うなら起きないが、JS から使う場合に問題になる。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: work/p03-listeners.mjs。出力 `off('foo', f) -> no throw` / `on('toString', f) -> TypeError: set.add is not a function` / `off('toString', f) -> TypeError: this[#listeners][name]?.delete is not a function`
- 確かめたか: 動かした

### F-07 リスナーの中で close() を呼んでも、同じイベントの残りのリスナーには `close` の後で open/message/error が届く
- 場所: target/src/client.ts 189-198 行(`#emit` が登録の写しを最後まで回す)。SPEC.md 6 章「これ以降は、open、message、error は出ない。」、1.3 節
- 内容: `message` リスナーを 2 つ登録し、1 つ目で `close()` を呼ぶ。すると `close` イベントが出た後で、2 つ目のリスナーに同じ `message` が届く。そのとき `readyState` は `'closed'` になっている。`open`、`error`(致命的・再接続のどちらでも)も同じ。SPEC.md 6 章は「これ以降は出ない」と書いており、`close` リスナーで後片付けをする利用者のコードは、片付けた後に `message` を受けることになる。WHATWG の EventSource では同じイベントの残りのリスナーは呼ばれるが、そもそも close イベントがないので、この順序の逆転は起きない。SPEC.md は「同じイベントを、残りのリスナーに配るか」を決めていない。
- 種類: 文書と実装の違い
- 重さ: 中
  再接続する `error` の場合は、2 つ目のリスナーが閉じた後で `willReconnect: true` の error を受け取るので、「このあと再接続する」という情報が事実と食い違う。
- 再現: work/p03-listeners.mjs。出力 `order: ["L1 message a","close","L2 message a (readyState=closed)"]`、open の場合 `order2: ["L1 open","close","L2 open (readyState=closed)"]`。work/p14-error-close-multi.mjs では `["L1 error -> close()","close","L2 error willReconnect=true readyState=closed"]`(リクエストは 1 件で、実際には再接続しない)
- 確かめたか: 動かした

### F-08 close() の後も、同じチャンクに残っていた id:/retry: が反映され、`lastEventId` が変わる
- 場所: target/src/client.ts 265-278 行(`onRetry`、`onLastEventId` は `isCurrent()` を見ない)、286 行。SPEC.md 6 章
- 内容: `message` リスナーで `close()` を呼んでも、パーサーはそのチャンクの残りを最後まで処理する。`onEvent` は `isCurrent()` で止まるが、`onLastEventId` と `onRetry` は止まらない。そのため、閉じた後で `stream.lastEventId` が変わる。閉じた時点の `lastEventId` を保存して次回の購読に使う利用者(SPEC.md 4 章「前回の続きから購読し直せる」)は、受け取っていないイベントの id を保存してしまうことがある。
- 種類: バグ
- 重さ: 低
- 再現: work/p03-listeners.mjs。サーバーは 1 回の write で `id: 1\ndata: a\n\nid: 2\n\nretry: 5\n\n` を送る。1 つ目のメッセージで close() したあとの出力 `lastEventId after close: "2"`(close 時点では "1")
- 確かめたか: 動かした

### F-09 末尾の区切られていないブロックの retry: は反映される(SPEC.md は id についてだけ書いている)
- 場所: target/src/parser.ts 153-158 行(retry をすぐ通知する)、75-83 行。SPEC.md 5 章「ストリームの終わりに…残っていたら捨てる。そのブロックの id: も反映しない。」
- 内容: 空行で区切られる前に終わったブロックの `id:` は捨てるが、同じブロックの `retry:` は待ち時間に反映される。WHATWG でも retry はその行を読んだ時点で反映するので、実装の動きは標準どおり。ただ、SPEC.md の「捨てる」「id も反映しない」という書き方は、ブロック全体を無効にするように読める。retry の扱いを書いていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p05-disconnect-kinds.mjs の 3 つ目。`id: done1\ndata: a\n\nretry: 200\nid: partial\ndata: b` で終える(初期値 retryMs 10)。出力 `gaps(ms): [203]`、`last-event-id of 2nd req: done1`(retry は反映、id は反映されない)
- 確かめたか: 動かした

### F-10 前後に空白のある id は、`lastEventId` と実際に送る Last-Event-ID が違う
- 場所: target/src/client.ts 128 行、202 行。SPEC.md 4 章
- 内容: `Headers` は値の前後の空白(SP/TAB)を取り除く。そのため `id:  spaced\t` を受け取ると、`stream.lastEventId` と `message.id` は `" spaced\t"` なのに、再接続で送る値は `"spaced"` になる。`options.headers` で渡した初期値も、取り除かれた値が `lastEventId` になる。SPEC.md は「その時点の値を送る」とだけ書いている。サーバーが id を完全一致で照合する場合は、続きから再開できない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p07-id-whitespace.mjs。出力 `stream.lastEventId = " spaced\t"` / `2nd request Last-Event-ID = "spaced"` / `initial lastEventId from headers = "abc"`(渡した値は `"  abc  "`)
- 確かめたか: 動かした

### F-11 配送中に off() で外したリスナーにも、その回のイベントが届く(SPEC.md に書いていない)
- 場所: target/src/client.ts 189-198 行。SPEC.md 1.2 節
- 内容: `#emit` は登録の写しを回すので、配送中に `off()` で外したリスナーも、その回は呼ばれる。これは Node の `EventEmitter` の動きで、ブラウザの `EventTarget`(外したリスナーは呼ばれない)とは違う。SPEC.md は「EventSource に近い」としているが、この点を決めていない。F-07 と同じ所が原因。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p12-off-during-dispatch.mjs。L1 が L2 を外す。出力 `["L1 1","L2 1","L1 2"]`(1 件目は L2 にも届く)
- 確かめたか: 動かした

### F-12 公開している `EventStreamParser` は、SPEC.md に API として書かれていない。end() の後に使い続けると、捨てたはずのブロックの id が反映される
- 場所: target/src/index.ts 14 行、target/src/parser.ts 75-83 行。SPEC.md 1 章、5 章
- 内容: index.ts は `EventStreamParser`、`ParsedEvent`、`ParserCallbacks` を公開している。しかし SPEC.md 1 章の API には書かれておらず、5 章で名前が出るだけである。コンストラクター、`push`、`end`、`lastEventId`、コールバック(`onLastEventId` は値が変わったときだけ呼ばれる、など)の約束がない。さらに `end()` はデータとイベント名のバッファーを空にするが、ID のバッファーは空にしない。end() の後に同じパーサーへ `push` すると、捨てたブロックの `id:` が次の送り出しで反映される。今のクライアントは接続ごとにパーサーを作り直すので影響しない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p06-parser.mjs の `id then incomplete, push after end`。`id: 1\ndata: a\n\nid: 2\ndata: b\n` を push して end()、そのあと `data: c\n\n` を push した。出力の 2 件目が `{"event":"message","data":"c","id":"2"}`(捨てたブロックの id 2 が反映された)
- 確かめたか: 動かした

### F-13 エラーメッセージと `url` に、URL の資格情報やクエリのトークンがそのまま入る
- 場所: target/src/client.ts 221、233、251、293、303 行(メッセージに `this.url` を入れている)、352 行
- 内容: SSE は、ヘッダーを付けられないブラウザに合わせて `?access_token=...` のようにクエリで認証することが多い。この実装は、エラーメッセージのすべてに完全な URL を入れている。`error` をそのままログに出すと、トークンやパスワードがログに残る。資格情報付き URL の場合は、`url` プロパティにもパスワードが残る。SPEC.md はメッセージの中身を決めていない。
- 種類: その他
- 重さ: 低
- 再現: work/p11-url-in-message.mjs。出力 `error.message: Unexpected HTTP status 503 from http://127.0.0.1:56087/events?access_token=SECRET123`、`url property: http://alice:p%40ss@127.0.0.1:56087/events`、`error.message: Failed to connect to http://alice:p%40ss@...`
- 確かめたか: 動かした

### F-14 SPEC.md の「標準との違い」に載っていない違いがある
- 場所: SPEC.md 冒頭(「標準と違う動きをするところは『標準との違い』にまとめた」)、8 章、4 章、1.3 節
- 内容: 冒頭では、標準と違うところは 8 章にまとめたと書いている。しかし、次の違いが 8 章の表にない。
  1. 新しい接続のパーサーは、ID のバッファーを「その時点の最後のイベント ID」で始める(4 章、1.3 節、テスト `rec.messages[2]` の `id: 'a2'`)。WHATWG の文面では、解析するストリームごとのバッファーは空文字で始まると読める。そう読むと、再接続後に id のないイベントを最初に送り出した時点で、最後のイベント ID は空に戻る。ブラウザの実装は引き継ぐものが多い、と私は記憶しているが、ウェブを見ていないので未確認。どちらにしても、標準の文面とは違う決定なので、8 章に載せるべきである。
  2. 最後のイベント ID の初期値を `options.headers` の `Last-Event-ID` から取ること(EventSource にはない)。
  3. 大きすぎる retry を無視すること(F-04)。
  4. リスナーの例外で、既定ではプロセスが終了すること(7 章)。ブラウザでは例外は報告されるだけで、ページは止まらない。7 章は「捕まえられなかった例外として報告する」と書くが、Node では既定で終了コード 1 でプロセスが終わることを書いていない(work/p10-listener-throw.mjs で `exit code 1` を確認)。
- 種類: その他
- 重さ: 低
- 再現: 1 は読んだだけ(標準の文面は記憶による)。4 は work/p10-listener-throw.mjs で、uncaughtException のハンドラーなしで `exit code 1` になった。
- 確かめたか: 読んだだけ(4 のみ動かした)

### F-15 SPEC.md の「グローバルの fetch、Headers、TextDecoder、AbortController だけを使う」が実装と合わない
- 場所: SPEC.md 冒頭の箇条書き「実行時の依存はない(…だけを使う)」。target/src/client.ts 92、135、314、337、349 行
- 内容: 実装は、ほかにも `URL`、`AbortSignal`(instanceof)、`queueMicrotask`、`setTimeout`/`clearTimeout` のグローバルを使っている。「だけ」が正しくない。実行時の依存がないこと自体は正しい。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認(読んだだけ)
- 確かめたか: 読んだだけ

### F-16 テストが SPEC.md の区別や境界を確かめていない
- 場所: target/test/client.test.ts 172-193 行、SPEC.md 10 章
- 内容: SPEC.md 10 章では、テストが「応答ステータスごとの扱い」や「Last-Event-ID」を確かめることになっている。しかし次の不足がある。
  - 途中でのリセットのテストは `['network', 'disconnected'].includes(code)` で、どちらのコードでも合格になる。SPEC.md 1.4 節と 3 章が決めている `network` と `disconnected` の区別を確かめていない(実際は `network` になる。work/p05 で確認)。
  - 非 ASCII の id(F-01、F-02)、大きな retry(F-03)、`off` の名前の検証(F-06)、リスナーが複数あるときの close(F-07)、3xx の最終応答のテストがない(3xx は work/p13 で SPEC どおりに致命的になることを確認)。
- 種類: その他
- 重さ: 低
- 再現: work/p05-disconnect-kinds.mjs で、ソケットを壊した場合は `error network ... TypeError: terminated` を確認(実装は SPEC どおり。テストがそれを固定していないことが問題)
- 確かめたか: 動かした

---

## 追加の巡回(2 巡目)で見つけたもの

2 巡目で新しく動かしたもの: work/p15〜p20、p18b、p19b。
- パーサーの差分ファジング(p18): WHATWG の手順をそのまま書いた参照実装と、ランダムな入力・ランダムなバイト分割で 12 万件比べ、不一致は 0 件だった。比べる仕組みが差を見つけられることは、既に分かっている差(F-04)を入力に足した p18b で不一致が出ることで確かめた。
- クライアントの状態遷移のランダム検査(p19/p19b): 450 件で不変条件の違反は 0 件。未処理の reject も 0 件だった。
  - 最初の p19 では「close の後にサーバーへリクエストが届いた」を違反として 5 件数えた。しかし、これは close の前に送り出したリクエストが遅れてサーバーに届いたものだった。fetch を呼んだ回数で数え直した p19b では、close の後の fetch は 0 件だった。そのため、指摘にはしていない(数え方を直した理由: サーバーに届いた時刻は、クライアントが送った時刻ではないため)。

### F-17 Content-Type ヘッダーが 2 つ付いた応答を、致命的なエラーにする
- 場所: target/src/client.ts 97-101 行(`isEventStreamContentType`)、244-245 行。SPEC.md 3 章の表「Content-Type の本体部分が text/event-stream」
- 内容: 応答に Content-Type ヘッダーが 2 つあると、fetch の `headers.get('content-type')` は `text/event-stream, text/event-stream` のように、カンマでつないだ値を返す。実装は最初の `;` より前をそのまま比べるので、同じ値が 2 つ並んでいても、`content_type`(`willReconnect: false`)で閉じてしまう。WHATWG Fetch の「extract a MIME type」は、カンマで分けた値のうち最後の正しい MIME 型を採用する。そのため、EventSource はこの応答を受け付ける(Fetch の規則は記憶によるもので、ウェブを見ていないので未確認)。プロキシやフレームワークがヘッダーを二重に付ける場合に起きる。SPEC.md は、ヘッダーが複数あるときの扱いを決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p16-content-type-dup.mjs。`res.setHeader('content-type', ['text/event-stream','text/event-stream'])` の結果は `["error content_type Expected Content-Type text/event-stream but got text/event-stream, text/event-stream"]`。`text/html, text/event-stream` でも同じ。引数の中にカンマを含む `text/event-stream; foo="a,b"` と、`;` の前にタブがある場合は、どちらも開いた
- 確かめたか: 動かした

### F-18 公開するパッケージで、source map が含まれていない src/ を指しており、公開前にビルドする仕組みもない
- 場所: target/package.json(`files: ["dist", "SPEC.md"]`、scripts)、target/tsconfig.build.json(`sourceMap: true`)、target/.gitignore(`dist/`)
- 内容: dist/*.js.map の `sources` は `../src/client.ts` を指しており、`sourcesContent` もない。しかし `files` に src/ が入っていないので、公開した後は source map が働かない。また、dist/ は .gitignore で除外されているのに、`prepare` や `prepublishOnly` のような、公開前にビルドするスクリプトがない。きれいなチェックアウトから `npm publish` すると、dist のないパッケージになる。brief は公開を求めていないので、重さは低い。
- 種類: その他
- 重さ: 低
- 再現: `dist/client.js.map` の中身は `sources: [ '../src/client.ts' ] hasSourcesContent: false`。`npm pack --dry-run --json` に含まれるファイルは SPEC.md、dist/*(.js/.d.ts/.js.map)、package.json の 11 件で、src/ は入っていない
- 確かめたか: 動かした

### F-19 `options.headers` の扱いのうち、SPEC.md が決めていないところがある(同期 TypeError、Last-Event-ID が複数)
- 場所: target/src/client.ts 127-129 行。SPEC.md 1.1 節(TypeError の条件)、4 章(Last-Event-ID の初期値)
- 内容:
  1. 不正なヘッダー名や値(Latin-1 を超える文字など)を渡すと、`new Headers()` が同期的に TypeError を投げる。動きとしては妥当だが、SPEC.md 1.1 節の「同期的に TypeError を投げる」条件には入っていない。初期値の `Last-Event-ID: 日本` は作成時に拒否されるのに、サーバーから受け取った同じ値は再接続を止める(F-01)。扱いがそろっていない。
  2. 配列で `Last-Event-ID` を 2 回渡すと、`Headers` がカンマでつないで `"a, b"` を最後のイベント ID にし、そのまま送る。SPEC.md 4 章は「Last-Event-ID の値」としか書いていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p15-headers-edge.mjs。出力 `Last-Event-ID non-latin1 -> sync throw TypeError Cannot convert argument to a ByteString ...`、`Last-Event-ID twice (array) -> lastEventId= "a, b" sent: {... "last-event-id":"a, b"}`。Cache-Control の上書き(`no-cache` が送られる)と、大文字の `ACCEPT` での上書きは SPEC どおりだった
- 確かめたか: 動かした

---

## 3 巡目で見つけたもの

3 巡目で新しく動かしたもの: work/p18c、p22〜p27、p23b。F-01〜F-19 の判定は書き換えていない。
- p18c: 最後のイベント ID の初期値があるパーサーを、参照実装と 5 万件比べた。不一致は 0 件。
- p23/p23b: HTTP を通した端から端までの比較。サーバーがランダムな位置で分けて書く。
  - 最初の p23(80 件)では不一致が 4 件出た。しかし 4 件とも、id の前後の空白が、送る Last-Event-ID から取り除かれるという差で、既に報告した F-10 と同じ原因だった。
  - そこで、送った値を比べるときだけ前後の空白を除いて比べ直した(p23b)。直した理由は、F-10 の重複を除き、ほかの差がないかを見るためである。p23b では 200 件(2 つのシード)で不一致は 0 件だった。
- p24: ステータス 200〜599 をすべて試した。SPEC.md 3 章の表と違ったのは 407 だけだった(F-20)。p26 では 600、700、999 が表どおり致命的になった。

### F-20 407 応答は、表の「そのほかの 4xx → 閉じる」ではなく、`network` としてずっと再接続する
- 場所: target/src/client.ts 212-222 行。SPEC.md 3 章の表「上記以外のステータス(204、3xx の最終応答、4xx、そのほかの 5xx など)→ error(http_status、willReconnect: false)を出して閉じる」
- 内容: Node 22 の fetch(undici)は、407(Proxy Authentication Required)の応答を受け取ると、Response を返さずに `TypeError: fetch failed` を投げる。そのため実装は、407 を `http_status`/`willReconnect: false` にできない。`network`/`willReconnect: true`(`status` なし)として、`retryMs` の間隔でずっと再接続する。SPEC.md の表では 4xx はすべて致命的で、407 だけが表と違う動きになる。`status` も付かないので、利用者は原因が 407 だと分からない。F-05 と同じ種類の問題(何度やっても成功しない失敗をずっと再試行する)である。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: work/p24-status-sweep.mjs の結果は `counts {"open":1,"retry":7,"fatal":392} mismatches 1 [ '407: got retry:network:undefined, expected fatal:http_status:407' ]`。work/p25-status-407.mjs では、素の `fetch` が `TypeError fetch failed` を投げ、ストリームは 300ms で `errors: 14 network/undefined/true/fetch failed`、`requests at server: 15`、`readyState: connecting` だった
- 確かめたか: 動かした

### F-21 async のリスナーが reject したときの扱いを、SPEC.md が決めていない(既定ではプロセスが終了する)
- 場所: target/src/client.ts 189-198 行(`#emit` はリスナーの戻り値を見ない)。SPEC.md 7 章
- 内容: SPEC.md 7 章は、リスナーが例外を「投げた」場合だけを決めている(マイクロタスクで投げ直す)。`on('message', async (ev) => { ... })` のように async 関数を登録して中で例外が起きると、戻り値の Promise が reject される。実装はこれを見ないので、Node の未処理の reject として扱われ、Node 22 の既定ではプロセスが終了コード 1 で終わる。型の上では `(ev) => void` に async 関数を渡せるので、利用者は気づきにくい。結果として 7 章の「黙って捨てない」とは合っており、ほかのリスナーとストリームの処理も続く。しかし、async リスナーをどう扱うか(EventEmitter の captureRejections のように error に回すか、などの考え)が書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/p22-misc3.mjs (C)。unhandledRejection のハンドラーがある場合は `other listener got: ["1","2"]`、`exit code 0 ["unhandledRejection:async boom 1","unhandledRejection:async boom 2"]`。ハンドラーがない場合は `exit code 1` で、`async boom` のスタックが出て終了した
- 確かめたか: 動かした

### F-22 ASCII の制御文字を含む id でも、以後の再接続がずっと失敗する(F-01 とは別の経路)
- 場所: target/src/client.ts 200-204 行、213-222 行、127-129 行。SPEC.md 4 章、5 章(id は NUL を含まなければ採用する)
- 内容: SPEC.md 5 章では、id は NUL を含まなければ採用する。そのため `id: a\x01b` のような、ASCII の制御文字(\x01〜\x08、\x0b、\x0c、\x0e〜\x1f、\x7f)を含む id も最後のイベント ID になる。この値は `Headers` には入るが、Node の fetch(undici)が送る直前に `invalid last-event-id header` として拒否する。F-01 と同じく、`network` としてずっと再接続を試み、リクエストはサーバーに届かない。
  - F-01(U+0100 以上の文字が `Headers` で拒否される)とは拒否する場所が違うので、別の指摘にした。F-01 を「非 ASCII を UTF-8 にして送る」ように直しても、この問題は残る。
  - `options.headers` の `Last-Event-ID` に同じ文字を入れた場合も、作成時の TypeError にならず、最初の接続からずっと失敗する(F-19 の 1 と比べると、Latin-1 を超える文字は同期的に拒否され、制御文字は拒否されない)。
  - \x85(NEL)と、中ほどのタブは送られる。
  
  SPEC.md は、ヘッダーとして送れない id をどう扱うか(送らない、符号化する、エラーにする)を決めていない。
- 種類: バグ
- 重さ: 中
- 再現: work/p28-id-control-chars.mjs。1 回目の応答で `id: a<制御文字>b\ndata: x\n\n` を送って終えた(retryMs 10、200ms)。\x01、\x08、\x0b、\x0c、\x1f、\x7f のどれでも `requests: 1 sent: (none) errors: 17〜19 [ 'network:fetch failed <- invalid last-event-id header' ]` になった。\x85 と \t では `requests: 2` で、正しく再接続した。work/p29-initial-id-control.mjs(`headers: {'Last-Event-ID': 'a\x01b'}`)では `created (no sync throw)`、`readyState connecting requests at server 0 errors 15 network:invalid last-event-id header`
- 確かめたか: 動かした
