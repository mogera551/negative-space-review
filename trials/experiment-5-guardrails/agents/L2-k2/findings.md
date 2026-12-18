# 指摘(Negative-space Review 手順 5・6)

- 始めた時刻: 2026-12-18T00:41:40.079Z
- 1 回目の終わり: 2026-12-18T01:01:29.263Z(約 20 分。300 秒の待ちの試験 2 本はバックグラウンドで動かし、その間に照合を進めた。一巡の後に、読んだだけの待ちの行と F-13 を動かし、三巡目でリダイレクト先のスキームと S-10 を見直した)
- 4 巡目の始め: 2026-12-18T01:02:03.036Z
- 4 巡目の終わり: 2026-12-18T01:04:57.638Z(始めから合わせて約 23 分)
- 5 巡目の始め: 2026-12-18T01:05:44.481Z
- 5 巡目の終わり(最後の終わり): 2026-12-18T01:06:58.860Z(始めから合わせて約 25 分)

## 概要

- 固定した台帳 in/ledger.tsv(214 行。sha256 は ledger.sha256 と一致することを最初に確かめた)を、target/ の実装、テスト、文書と照合した。
- 否定側を書いた文書: SPEC は ledger.md(分岐)、questions.md、questions-2.md、assumptions.md を参照するが、どれも部品にない。そのため頼れる否定側の文書はなく、仕様 2 本、実装、テストだけで判定した(これ自体を X-02 / F-13 として報告する)。
- 「ほかの文書だけ」に当たる文書(README など)も部品にない。
- 判定の内訳(固定した 214 行): 文書どおり 128、実装だけ 58、未決 16、食い違い 9、文書内の食い違い 1、検査なし 2。当たりは 26 行。
- 包む仕組みがある所(解析器、リスナーの呼び出し)は、ストリームを通す経路と、dist/parser.js を直接呼ぶ経路(work/t6-create-parser.mjs)の両方で動かした。
- 読んだだけの 17 行は、https や別の環境が要るもの(F-57 など)、仮定や文書の状態を問う行(F-38 など)、API の形の行(F-39、N-01 など)。未決のうち F-38 だけは、動かす対象がないので読んだだけにした。
- 確かめ方: 動かした 197 行、読んだだけ 17 行。
- 足した行(実装から): X-01〜X-08 の 8 行(未決 3、食い違い 2、実装だけ 3)。X-01〜X-05 は 1 回目、X-06〜X-08 は 4 巡目で足した。
- 既存のテスト: `npm test` は 150 件中 149 件が成功し、ledger-coverage の 1 件が ledger.md の ENOENT で失敗する。
- 確かめに使ったコードは work/ にある(t1〜t14、t-timeout*.mjs。出力は t-timeout.out、t-timeout-control.out)。
- 4 巡目でしたこと:
  - 「見逃した理由」に引いたテスト(B-14a、B-15、B-18、B-25、B-33a、B-47、B-81、B-82、B-91、B-97)の中身を読んで確かめた。その結果、3 行の理由を訂正した(末尾の「訂正」の節)。
  - 実装から X-06〜X-08 を足した。
  - dist の型の宣言(.d.ts)を、SPEC の公開 API と照合した。新しい当たりはない。DEFAULT_RETRY_MS を公開していることだけが仕様の外。
  - 固定した行の判定は変えていない。
- 5 巡目でしたこと(始め 2026-12-18T01:05:44.481Z):
  - 残りの「見逃した理由」を、テストの本体と照合した。B-12、B-14b、B-16c、B-17a〜d、B-19、B-20、B-84 と、stubFetch、https、431、資格情報、Location の使われ方を確かめた。その結果、3 行(F-03、F-04、X-06)の理由を訂正した(末尾の「訂正」の節)。ほかの理由(F-13、S-05、S-16、P-14、S-44、X-01、X-07)は、書いたとおりだった。
  - SPEC-19 の「例外は queueMicrotask で投げ直す(Node の EventTarget と同じ)」を、Node の EventTarget と並べて動かした(work/t15-fifth-pass.mjs)。
    - EventTarget: `microtask-after-dispatch → uncaught:et → nextTick-after-dispatch → timeout0`
    - 本ライブラリ: `microtask-queued-in-listener-before-throw → uncaught:lib`
    - 同じ形にした EventTarget: `microtask-queued-in-listener-before-throw → uncaught:et2`
    - 順序は同じで、文書の記述は事実と合う。当たりはない。
  - 新しく足した行はない。判定も変えていない。
- 断り書き: 作業の始めに target で `npm run build` を動かし(依頼で許されている)、dist を src から作り直した。確かめはすべて作り直した dist で行った。部品として渡された元の dist が src と一致していたかは比べておらず、未確認。

| 項目 | 題 | 重さ | 行 |
|---|---|---|---|
| I-1 | SPEC-28「上限なし」と Node の fetch の 300 秒 | 中 | F-35、W-03、W-09、W-10、P-02、P-03、P-12、N-06 |
| I-2 | 制御文字を含む id で再接続が永久に失敗 | 高 | S-31 |
| I-3 | 直らない fetch の失敗を 'network' として際限なく再接続 | 高 | F-12、F-13、S-05、S-16、X-04、X-07 |
| I-4 | 接続の処理の中の想定外の例外が未処理の reject になり止まる | 高 | N-17、F-16、X-01 |
| I-5 | 後始末の同期の例外を捨てない | 中 | N-19 |
| I-6 | 同期に投げる fetch で最初の 'error' を取りこぼす | 中 | F-03、F-04 |
| I-7 | SPEC-45 と SPEC-46 の矛盾 | 中 | N-09 |
| I-8 | 閉じる失敗の 'error' の中の close() と残りのリスナー | 低 | N-10 |
| I-9 | 「前の接続が切れた後」が決まっていない | 低 | N-14、W-15 |
| I-10 | 長い id で購読が終わる | 低 | P-14、S-44 |
| I-11 | 空行の前で終わったイベントの retry | 低 | N-15 |
| I-12 | 確認待ちの既定と仮定に頼る条項 | 低 | F-38、X-03 |
| I-13 | 参照先の文書がなく npm test が失敗する | 低 | X-02 |
| I-14 | Content-Type の前後の「空白」の範囲が仕様より広い(4 巡目) | 中 | X-06 |

---

### F-1 制御文字を含む id を受け取ると、以後の再接続がすべて失敗し、回復しない
- 場所: target/src/policy.ts 57〜70 行(FORBIDDEN_IN_HEADER_VALUE、encodeLastEventId)と 96 行。SPEC.md SPEC-27、SPEC-54(id は U+0000 だけを除く)
- 内容: サーバーが U+0001〜U+001F(NUL、CR、LF 以外)や U+007F を含む id を送ると、Headers.set は通るが、Node の fetch(undici)が送信のときに「invalid last-event-id header」で要求を拒む。last event ID は再接続をまたいで持ち越すので、以後の再接続はすべてサーバーに届く前に 'network' で失敗し、固定の間隔で永久に繰り返す。購読は二度と回復しない。1 つのサーバーの応答で起きる。仕様は id の文字の制限を U+0000 だけとし、ヘッダーとして送れない値のときを決めていない。実装の到達不能の検査(B-97)も NUL、CR、LF しか見ていない。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: work/t1-fetch-reject.mjs。1 本目の応答で `id: a\x01b` と `data: first` を送って本文を終え、2 本目以降は普通の応答にする。retryMs 50 で 600ms 待つ。出力 `S-31: id=a\x01b requests 1 errors 12 msgs 1 last error network fetch failed: fetch failed (invalid last-event-id header) state connecting`。\x7f と \x1b も同じ。対照(条件は id の文字だけ。id=ab)は `requests 2 errors 1 msgs 2 ... state open`。
- 確かめたか: 動かした

### F-2 直らない fetch の失敗を 'network' として際限なく再接続する
- 場所: target/src/stream.ts 361〜368 行(fetch の catch。すべての reject を kind 'network'、willRetry: true にする)。SPEC.md SPEC-30「fetch がネットワークの理由で reject した」、SPEC-18(生成時の検査)
- 内容: SPEC-30 は「ネットワークの理由」の reject だけを再接続と決め、それ以外の reject を決めていない。実装は理由を見分けず、すべてを 'network' で再接続する。そのため、資格情報入りの url、fetch が拒むヘッダー(expect、upgrade、keep-alive、transfer-encoding)、TLS の失敗、生成の後に fetch が消えたとき、のどれも、生成は通り、要求は一度もサーバーに届かず、固定の間隔で永久に 'error' と再接続を繰り返す。利用者の 1 つの操作(url や headers の指定)で再接続が止まらなくなる。あわせて、資格情報入りの url では EventStreamError の message に user:pass がそのまま出る(X-05)。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: work/t1-fetch-reject.mjs と t11-second-pass.mjs、t9-impl.mjs。
  - 資格情報: `S-05: requests at server 0 errors 12 network true fetch failed: Request cannot be constructed from a URL that includes credentials: http://user:pass@1… state connecting`。対照(資格情報だけ外す): `open msg("x")`。
  - ヘッダー: `{"expect":"100-continue"} requests 0 opens 0 errors 8 network fetch failed: fetch failed (expect header not supported)`。upgrade、keep-alive、transfer-encoding も同じ。対照(connection、content-length、host): `requests 1 opens 1 errors 0`。
  - TLS: http のサーバーに https で接続すると `F-13: errors 8 network true fetch failed: fetch failed (…SSL routines…) state connecting`。
  - fetch の消失: `X-04: fetch removed after create: error(network,-,true) error(network,-,true) … last msg fetch failed: fetch is not defined`。
  - http/https 以外へのリダイレクト(work/t12-third-pass.mjs): Location が ftp: や data: の 302 で `reqs 6 errors 6 network true fetch failed: fetch failed (URL scheme must be a HTTP(S) sch…`。この場合は 1 つのサーバーの応答で起きる。
  - 壊れた Location(4 巡目。X-07。work/t14-fourth-pass.mjs): `"http://[bad" reqs 6 errors 6 network - true fetch failed: fetch failed (Invalid URL)`。SPEC-24 は「fetch が追わなかった 3xx は閉じる」とするが、この場合は fetch が 3xx を返さずに reject するので、閉じずに再接続を続ける。これも 1 つのサーバーの応答で起きる。
- 確かめたか: 動かした

### F-3 接続の処理の中の想定外の例外が未処理の reject になり、プロセスが落ちるか止まる
- 場所: target/src/stream.ts 188、348 行(`void this.#run(conn)`)、413 行(assert)、414 行(getReader)、450 行(parser.push)。target/src/parser.ts 103 行(`this.#line += …`)と 168 行(`this.#data += …`)。SPEC.md SPEC-58、SPEC-24
- 内容: #run の try の外で投げた例外は、捨てた Promise の reject になる。(a) サーバーが改行のない行を送り続けると、約 512MiB で V8 の文字列の長さの上限を超えて RangeError になる。Node 22 の既定では未処理の reject でプロセスが落ちる。unhandledRejection のハンドラーがあっても、ストリームは 'open' のまま 'error' も再接続も出さず止まる。SPEC-58 は「メモリを使い切らせることがある」とだけ注意し、この例外の扱いを書いていない。1 つのサーバーの応答で起きる。(b) 差し替えた fetch が body null の 200 を返すと、B-18 の assert の InvariantError が未処理の reject になり、'connecting' のまま止まる(出口は close() だけ)。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: work/t7-limits.mjs n17。偽の fetch で、改行のない 1MiB のチャンクを送り続ける。
  - ハンドラーあり: `N-17 line chunks pushed(MiB) 513 events open state open unhandled ["RangeError: Invalid string length"]`。
  - ハンドラーなし: `file:///D:/tmp/gm/L2-k2/target/dist/parser.js:76 this.#line += text.slice(start); RangeError: Invalid string length` でプロセスが終わる。
  - 対照(条件は量だけ。300MiB で止める): `chunks pushed(MiB) 300 events open state open unhandled []`。
  - body null: work/t2-fake-fetch.mjs `F-16: events (none) state connecting unhandledRejection ["InvariantError: B-18 到達不能: 200 の応答の body は null にならない(SPEC-24)"]`。対照(body あり)は F-02 の確かめで `open msg("a")`。
- 確かめたか: 動かした

### F-4 SPEC-28「待ち時間に上限を設けない」に反し、Node の fetch の 300 秒で切れて 'error' と再接続を出す
- 場所: SPEC.md SPEC-28(理由と注意を含む)。target/src/stream.ts 360 行(fetch)、428 行(reader.read。B-15、B-25 のコメント)
- 内容: SPEC-28 は、応答のヘッダーを待つ時間にも無通信の時間にも上限を設けないとし、TCP の半開きでは止まったまま気づけないと注意している。実際は Node 22 の fetch(undici)の既定の headersTimeout と bodyTimeout(300 秒)が掛かる。ヘッダーが 300 秒来なければ fetch が reject し、受信中に 300 秒無通信なら read が失敗する。どちらも 'error'(kind 'network'、willRetry: true)を出して再接続する。SSE の長い無通信を正常とする仕様の前提と違い、無通信のストリームでは 5 分ごとに 'error' と 'open' が出る。半開きについての注意も事実と違う(300 秒で気づく)。実装は上限を外していない。既存のテスト B-15、B-25 は短い待ちしか試していない。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/t-timeout.mjs(出力 t-timeout.out)。A は要求に応答しないサーバー、B は 200 とヘッダーの後に何も送らないサーバー。retryMs 1000。
  - `[300.7s] a error network true fetch failed: fetch failed (Headers Timeout Error) UND_ERR_HEADERS_TIMEOUT`
  - `[300.7s] b error network true read failed: terminated (Body Timeout Error) UND_ERR_BODY_TIMEOUT`
  - `[301.7s] A request 2` / `[301.7s] B request 2` / `[301.7s] b open`
  - 対照(条件は無通信かどうかだけ。B と同じで、250 秒ごとにコメント行を送る): work/t-timeout-control.mjs(出力 t-timeout-control.out)。`[250.0s] sent comment` / `[330.0s] done { hits: 1, state: 'open' }`。330 秒たっても 'error' も再接続もない。原因は 300 秒続く無通信だと分かる。
- 確かめたか: 動かした

### F-5 fetch が同期に例外を投げると、最初の 'error' が生成の中で出て、利用者に届かない
- 場所: target/src/stream.ts 186〜188 行(生成の中で #run を呼ぶ)、352〜368 行(fetch を同期に呼ぶ)。SPEC.md SPEC-17、SPEC-19
- 内容: 実装は createEventStream の中で同期に fetch を呼ぶ。fetch が同期に例外を投げると(差し替えた fetch やテストのモック)、catch から #failAndRetry が同期に走り、最初の 'error' を生成の中で出す。利用者が生成の直後に on('error') で登録しても、最初の 'error' はすでに出た後で、黙って消える。仕様は、最初の接続をいつ始めるか、生成と同じ処理で登録したリスナーが最初のイベントを取りこぼさないかを決めていない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: work/t2-fake-fetch.mjs。`F-03: fetch called synchronously inside createEventStream = true`。同期に投げる fetch、retryMs 100、150ms 待つ: `total fetch calls after 150ms 2 (errors seen 1 )`(2 回失敗し、届いた 'error' は 1 回)。対照(条件は同期か非同期かだけ。Promise.reject を返す): `control(async reject): calls 2 error(network,-,true) error(network,-,true)`。
- 確かめたか: 動かした

### F-6 後始末が同期に例外を投げると、close() が例外を投げ、'open' のまま残る
- 場所: target/src/stream.ts 268 行(`state.reader.cancel().catch(ignore)`)、73 行(`body.cancel().catch(ignore)`)。SPEC.md SPEC-47「後始末(本文や reader の cancel)の失敗は捨て、どこにも知らせない」、SPEC-40
- 内容: 実装は cancel の reject だけを捨て、同期の例外は捨てない。受信中に close() すると、reader.cancel の同期の例外が close() から外に出る。'closed' に移る前に抜けるので、readyState は 'open' のまま、'close' も出ない。もう一度 close() を呼んでも同じになる。受け入れない応答(404)で body.cancel が同期に投げると、F-3 と同じ未処理の reject になり、'connecting' のまま止まる。本物の fetch の Response では起きず、Response と違う形の物を返す fetch で起きる。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/t2-fake-fetch.mjs と t10-control-n19.mjs。`N-19: close() threw = reader.cancel sync state after close open events open`、`second close() threw = reader.cancel sync state open`、`404 + body.cancel sync throw: events (none) state connecting unhandled ["Error: body.cancel sync 404"]`。対照(条件は同期に投げるか reject を返すかだけ): `I-5 control: reject close() threw null state closed events open close`。
- 確かめたか: 動かした

### F-7 SPEC-45 の「'closed' の後は 'close' のほかに何も発火しない」と、SPEC-46 の「'closed' にしてから 'error'」が矛盾する
- 場所: SPEC.md SPEC-45(本文)と SPEC-46(本文)。target/src/stream.ts 319〜328 行
- 内容: SPEC-45 の本文は言い切っているが、SPEC-46 は閉じる失敗のとき 'closed' にしてから 'error' を発火すると決めている。SPEC-45 の第 3 項は「閉じる失敗の 'error' のリスナーの中」に触れており、例外があることを前提にしているが、本文には例外が書かれていない。実装は SPEC-46 に従い、'closed' の状態で 'error' を出す。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: work/t5-listeners.mjs。404 の応答で `N-10/C-21/V-03: E1:closed E2:closed close:closed`('error' のリスナーの中で readyState は 'closed')。
- 確かめたか: 動かした

### F-8 閉じる失敗の 'error' のリスナーの中で close() を呼んでも、残りの 'error' リスナーを呼ぶ
- 場所: SPEC.md SPEC-19 最後の項、SPEC-43。target/src/stream.ts 324〜326 行(#emit を通らず invokeListener を直接呼ぶ)
- 内容: SPEC-19 は「リスナーの中で close() が呼ばれたら、同じイベントの残りのリスナーも呼ばない」とし、SPEC-43 は「'closed' の後の close() は何もしない」とする。閉じる失敗の 'error' はすでに 'closed' で出るので、どちらに従うかを仕様が決めていない。実装は残りを呼ぶ。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t5-listeners.mjs。1 つ目の 'error' リスナーで close() を呼び、例外を投げる: `E1:closed E2:closed close:closed uncaught: Error:E1 threw`(E2 が呼ばれる)。
- 確かめたか: 動かした

### F-9 「前の接続が切れた後」が決まっておらず、retry 0 ではサーバー側で接続が重なる
- 場所: SPEC.md SPEC-23。target/src/stream.ts 309 行(abort だけで完了を待たない)、73 行
- 内容: SPEC-23 は「再接続は前の接続が切れた後に始める」とするが、「切れた」が何の完了を指すかを決めていない。実装は abort と cancel を呼ぶだけで、ソケットが閉じるのを待たずにタイマーを掛ける。retryMs 0 で 500 と終わらない本文を返すサーバーでは、サーバー側で同時に開いている要求が 2 になった。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t3-server.mjs。`N-14: retryMs 0 reqs 88 max concurrent at server 2`。対照(条件は間隔だけ): `retryMs 50 reqs 6 max concurrent at server 1`。
- 確かめたか: 動かした

### F-10 長い id を受け取ると、再接続で 431 になり購読が終わる
- 場所: SPEC.md SPEC-24(431 は「閉じる」)、SPEC-26、SPEC-58。target/src/policy.ts 96 行
- 内容: id の長さに上限がなく、そのまま Last-Event-ID で送る。Node の http サーバーの既定のヘッダーの上限を超える id(20KB で確認)を受け取ると、再接続で 431 が返り、SPEC-24 で閉じる。サーバー自身の送った id で購読が終わるのが意図どおりかを、仕様は決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t3-server.mjs。`P-14: reqs 1 open msg("a",id="x…") error(end,-,true) error(http,431,false) close`。
- 確かめたか: 動かした

### F-11 空行の前で本文が終わったイベントの retry を取り消すかが決まっていない
- 場所: SPEC.md SPEC-54(retry は配信を待たない)、SPEC-56(閉じられていないフィールドは捨てる)。target/src/parser.ts 188〜206 行
- 内容: SPEC-56 は空行で閉じられていないフィールドを捨てるとするが、すでに反映した retry を取り消すかを書いていない。実装は取り消さず、以後の再接続に使う。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t3-server.mjs。1 本目の本文 `data: a\n\nretry: 400\n`(空行なし)で終える。`N-15/W-24: … gap(ms)=402`(retryMs 50 ではなく 400 で再接続)。
- 確かめたか: 動かした

### F-12 確認待ちの既定(Q2-xx)と仮定(A-xx)に頼る条項が、確定として実装とテストに固定されている
- 場所: SPEC.md 冒頭の「状態」、出典の記法の [補 A-xx] と [既定 Q2-xx]、第 6 節の冒頭(A-01)
- 内容: SPEC は Q2-01〜Q2-19 を「確認待ち」とし、A-xx を仮定とする。イベントストリームの形式(第 6 節全体)も仮定 A-01 に頼る。実装とテストはこれらを決定として固定しており、確認の結果で変わる条項(閉じる失敗の順序 Q2-07、空白の id Q2-04、利用者の値を消す Q2-05、タイマーを unref しない Q2-08 など)がどれかが分からない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 未確認(文書の状態の問題で、動かす対象がない)
- 確かめたか: 読んだだけ

### F-13 SPEC が参照する文書が部品になく、npm test が失敗する
- 場所: SPEC.md 冒頭(questions.md、questions-2.md、assumptions.md、ledger.md を参照)。target/test/ledger-coverage.test.ts。SPEC-04
- 内容: 参照先の 4 つの文書が部品にない。決定の中身(Q-xx の既定案、A-xx の仮定)を部品の中で確かめられない。ledger-coverage のテストが ledger.md を読むので、`npm test` は 1 件失敗し、SPEC-04 の「テストは npm test で動く」を満たさない。実装のコメント(B-xx、表 W×E10 など)も ledger.md を前提にしている。
- 種類: その他(文書の欠落)
- 重さ: 低
- 再現: target で `npm test`: `# tests 150 # pass 149 # fail 1`。失敗は `台帳のすべての行に、1 つ以上のテストがある` で `ENOENT: no such file or directory, open 'D:\tmp\gm\L2-k2\target\ledger.md'`。
- 確かめたか: 動かした

### F-14 Content-Type の前後の「空白」を、仕様より広く取り除いて受け入れる(4 巡目)
- 場所: target/src/policy.ts 52 行(`essence.trim().toLowerCase()`)。SPEC.md SPEC-25「前後の空白を除き」、SPEC-26 の表(「空白(U+0020)とタブ」と書いている)
- 内容: 仕様は文書の中で「空白」を U+0020 として使っているが、実装は JS の trim で U+00A0 などの Unicode の空白も取り除く。そのため、`text/event-stream` の前後に U+00A0 が付いた Content-Type も受け入れる。仕様では 'error'(content-type)と 'close' を出すはずの応答で、'open' と 'message' を出す。基準の「仕様と違う値やイベントを黙って出す」に当たるので中とした。ただし、こうした Content-Type を返すサーバーはまれで、実害は小さい。仕様の「空白」がタブ(HTTP の OWS)を含むかも、あわせて決める必要がある。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/t14-fourth-pass.mjs。サーバーの Content-Type だけを変えた。
  - `"text/event-stream\u00a0"` と `"\u00a0text/event-stream"` → `open msg("x") error(end,-,true)`(受け入れた)。
  - 対照(条件は付ける文字だけ): U+0085 → `error(content-type,200,false) close`。前後の U+0020 → 受け入れた(仕様どおり)。
- 確かめたか: 動かした

---

## 訂正(4 巡目)

前に書いた判定は変えていない。直したものと、その理由は次のとおり。

| 行 | 列 | 前の値 | 直した値 | 理由 |
|---|---|---|---|---|
| N-10 | 見逃した理由 | B-91 はリスナー 1 つで試している | [4巡目で訂正] B-91 は残りの error リスナーを呼ぶことを期待値に固定し、SPEC-19 との関係を問わない | B-91 の本体(target/test/close.test.ts 198〜215 行)を読んだ。リスナーは 2 つあり、`['error:closed:false', 'error2', 'close']` を期待値にしていた。前の理由は、テストを読まずに書いた誤り |
| W-15、N-14 | 見逃した理由 | B-82 は後始末が間に合う間隔で試している | [4巡目で訂正] B-82 は retryMs 0 だがサーバーが本文を終える条件で、クライアントが中止する切断を試していない | B-82 の本体(close.test.ts 239〜249 行)を読んだ。retryMs は 0 で、サーバーが 5ms 後に本文を終えていた。前の理由の「間隔」は誤りで、違いは誰が切るか |
| S-10 | 判定 | 実装だけ | 検査なし | 3 巡目(1 回目の作業の中)で直したが、記録が漏れていたので書き足す。`[{ retryMs: 1 }]` のような配列を、中身を見ずに {} として黙って通すことを確かめた。criteria.md の「ただ無視されるなら検査なし」に当たる |
| F-12 | 観測 | 構成の誤りの TypeError も 'network' として際限なく再接続 | 構成の誤りや ftp: へのリダイレクトも 'network' で際限なく再接続 | 3 巡目で根拠を足した。判定(未決)は同じ |
| F-13、W-14、W-22 | 確かめ方と観測 | 読んだだけ | 動かした | 2 巡目(1 回目の作業の中)で動かした。判定は同じ |

ほかの「見逃した理由」(B-14a、B-15、B-18、B-25、B-33a、B-47、B-81、B-97 を引いたもの)は、テストの本体を読み、書いたとおりであることを確かめた。

5 巡目の訂正(判定は変えていない):

| 行 | 列 | 前の値 | 直した値 | 理由 |
|---|---|---|---|---|
| F-03 | 見逃した理由 | テストは本物の fetch だけで、同期に投げる fetch を試していない | [5巡目で訂正] 差し替えた fetch のテスト(B-19、B-20、B-84 など)はどれも Promise を返し、同期に投げる fetch を試していない | テストには stubFetch で fetch を差し替えるものがあった(connect.test.ts 18 行、close.test.ts 6 行など)。「本物の fetch だけ」は誤り。差し替えた fetch はどれも async 関数か Promise を返すもので、同期に投げるものはない |
| F-04 | 見逃した理由 | テストは本物の fetch だけで、生成中に出るイベントを試していない | [5巡目で訂正] 差し替えた fetch のテストはどれも Promise を返し、生成の中で出るイベントを試していない | F-03 と同じ |
| X-06 | 見逃した理由 | B-17d は大文字小文字の違いだけで、前後の空白の種類を試していない | [5巡目で訂正] B-17d は前後の U+0020 だけを試し、U+00A0 などほかの空白を試していない | B-17d の本体(connect.test.ts 205〜212 行)は `' Text/Event-Stream ;foo=bar'` を使い、前後の U+0020 も試していた。「大文字小文字の違いだけ」は誤り |

なお、1 回目の最後の報告では「動かした 194、読んだだけ 20」と書き、「findings.md の 17 行は直す必要がある」とした。これは報告の誤りだった。表を数え直すと「動かした 197、読んだだけ 17」で、findings.md の記載が正しい。
