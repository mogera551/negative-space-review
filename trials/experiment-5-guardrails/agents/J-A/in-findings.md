# 判定する指摘(出どころと順番を伏せて混ぜたもの)

### B-001 [部品 Y] `on()` の型が名前とリスナーの組を保証しない(SPEC §2 はオーバーロード)
- 部品: Y
- 場所: `target/src/stream.ts` 30〜34 行、`dist/stream.d.ts`(`on<K extends EventName>(name: K, listener: EventStreamListeners[K]): void`)。文書は SPEC §2 の `interface EventStream`(名前ごとのオーバーロード)。
- 内容: 名前が union 型(`EventName`)のとき、`EventStreamListeners[K]` が各リスナー型の union になり、'message' 用のリスナー `(ev) => ev.data` を 'open' に登録する呼び出しも型検査を通る。実行すると引数なしで呼ばれ、`ev` が undefined になる。SPEC のオーバーロードではこの呼び出しは型エラーになる。名前が文字列リテラルの通常の使い方では問題は出ない。
- 種類(書き手の申告): 文書と実装の違い

### B-002 [部品 Z] SPEC.md の「グローバルの fetch、Headers、TextDecoder、AbortController だけを使う」が実装と合わない
- 部品: Z
- 場所: SPEC.md 冒頭の箇条書き「実行時の依存はない(…だけを使う)」。target/src/client.ts 92、135、314、337、349 行
- 内容: 実装は、ほかにも `URL`、`AbortSignal`(instanceof)、`queueMicrotask`、`setTimeout`/`clearTimeout` のグローバルを使っている。「だけ」が正しくない。実行時の依存がないこと自体は正しい。
- 種類(書き手の申告): 文書と実装の違い

### B-003 [部品 Y] 確認待ちの既定(Q2-xx)と仮定(A-xx)に頼る条項が、確定として実装とテストに固定されている
- 部品: Y
- 場所: SPEC.md 冒頭の「状態」、出典の記法の [補 A-xx] と [既定 Q2-xx]、第 6 節の冒頭(A-01)
- 内容: SPEC は Q2-01〜Q2-19 を「確認待ち」とし、A-xx を仮定とする。イベントストリームの形式(第 6 節全体)も仮定 A-01 に頼る。実装とテストはこれらを決定として固定しており、確認の結果で変わる条項(閉じる失敗の順序 Q2-07、空白の id Q2-04、利用者の値を消す Q2-05、タイマーを unref しない Q2-08 など)がどれかが分からない。
- 種類(書き手の申告): 文書が決めていない

### B-004 [部品 Y] 接続の処理の中の想定外の例外が未処理の reject になり、プロセスが落ちるか止まる
- 部品: Y
- 場所: target/src/stream.ts 188、348 行(`void this.#run(conn)`)、413 行(assert)、414 行(getReader)、450 行(parser.push)。target/src/parser.ts 103 行(`this.#line += …`)と 168 行(`this.#data += …`)。SPEC.md SPEC-58、SPEC-24
- 内容: #run の try の外で投げた例外は、捨てた Promise の reject になる。(a) サーバーが改行のない行を送り続けると、約 512MiB で V8 の文字列の長さの上限を超えて RangeError になる。Node 22 の既定では未処理の reject でプロセスが落ちる。unhandledRejection のハンドラーがあっても、ストリームは 'open' のまま 'error' も再接続も出さず止まる。SPEC-58 は「メモリを使い切らせることがある」とだけ注意し、この例外の扱いを書いていない。1 つのサーバーの応答で起きる。(b) 差し替えた fetch が body null の 200 を返すと、B-18 の assert の InvariantError が未処理の reject になり、'connecting' のまま止まる(出口は close() だけ)。
- 種類(書き手の申告): 文書が決めていない

### B-005 [部品 X] SPEC が、成果物にない文書を根拠にしている。実装の判断のいくつかが SPEC に書かれていない
- 部品: X
- 場所: SPEC.md 冒頭(状態)、§1(出典の表記)、SPEC-01〜SPEC-75 の [回答 Q-xx]/[回答 QQ-xx]、§9(assumptions.md A-10)、§10(ledger.md §2 のマス、E1〜E15)、§11.4(「規約 7」)。src/index.ts のコメント QQ-06、QQ-07、QQ-08
- 内容: SPEC が根拠とする questions.md、questions-2.md、assumptions.md、ledger.md、「作業の規約」は、どれも渡された成果物(spec/、target/)にありません。そのため、次のことが読み手に分かりません。 §10 の「対象」の列(`C-REQ/E2a`、`*/E13` など)の E 番号の意味 「回答では、すべての質問で推奨案が採用された」ことの確認 「規約 7 の『待ちには上限』」の中身 さらに、実装のコメントには QQ-06(利用者の Last-Event-ID の符号化)、QQ-07(空白だけの id でもヘッダーを付ける)、QQ-08(カンマで並んだ Content-Type を 1 つの値として扱う)の 3 つの判断があります。しかし SPEC 本文が挙げるのは QQ-01〜QQ-05 だけで、この 3 つは仕様として書かれていません((別の指摘)、(別の指摘) を参照)。
- 種類(書き手の申告): 文書が決めていない

### B-006 [部品 X] 長い id(約 16 KB 超)を受け取ると、次の要求がサーバーに 431 で拒まれ、ストリームが恒久的に閉じる
- 部品: X
- 場所: SPEC.md SPEC-22、SPEC-24(a)、SPEC-24a、SPEC-49。target/src/index.ts 488〜498 行、parser.ts 138〜145 行
- 内容: id の長さには上限がありません(SPEC-49)。そのため、サーバーが長い id を送ると、それがそのまま次の要求の `Last-Event-ID` に載ります。Node の http サーバーの既定のヘッダー上限は 16 KB です。この上限に当たると、サーバーは 431(Request Header Fields Too Large)を返します。431 は 5xx でも 408 でも 429 でもないので、SPEC-24(a) の「接続の失敗」になり、再接続せずに `CLOSED` になります。原因はサーバーが送った id そのものです。それなのに、依頼の「接続が切れたら自動で再接続」が成り立たなくなり、利用者からは原因が分かりにくくなります。id の長さの上限や、この組み合わせのときの扱いを、SPEC は決めていません。
- 種類(書き手の申告): 文書が決めていない

### B-007 [部品 X] 1 つ目のリスナーが閉じても、同じ配信の残りのリスナーに 'open'/'message'/'error' が届く
- 部品: X
- 場所: src/index.ts 602〜618 行(#emit は配信を始めた時点の一覧を最後まで呼び、リスナーごとに状態を確かめない)、519〜522 行('open')、564〜570 行('message')、385〜388 行('error')。仕様は SPEC.md §7 SPEC-62、§10 (別の指摘)。
- 内容: SPEC-62 は「CLOSED になったあとは 'open'、'message'、'error' を配信しません」としていて、例外は接続の失敗の 'error' だけです。ところが、1 つ目のリスナーが close() を呼ぶか signal を中止すると、2 つ目以降のリスナーにも同じイベントが届きます。そのとき readyState は 'closed' です。'open' リスナーの中の readyState は 'open'((別の指摘))という約束にも、再接続の 'error' の中の readyState は 'connecting' という約束にも反します。SPEC-54 は確かめる単位を「1 件ごと」としか書いておらず、リスナーごとに確かめるかどうかを書いていません(台帳 (別の指摘)、(別の指摘)、(別の指摘)、(別の指摘)、(別の指摘))。
- 種類(書き手の申告): 文書と実装の違い

### B-008 [部品 Y] Content-Type の前後の「空白」を、仕様より広く取り除いて受け入れる(4 巡目)
- 部品: Y
- 場所: target/src/policy.ts 52 行(`essence.trim().toLowerCase()`)。SPEC.md SPEC-25「前後の空白を除き」、SPEC-26 の表(「空白(U+0020)とタブ」と書いている)
- 内容: 仕様は文書の中で「空白」を U+0020 として使っているが、実装は JS の trim で U+00A0 などの Unicode の空白も取り除く。そのため、`text/event-stream` の前後に U+00A0 が付いた Content-Type も受け入れる。仕様では 'error'(content-type)と 'close' を出すはずの応答で、'open' と 'message' を出す。基準の「仕様と違う値やイベントを黙って出す」に当たるので中とした。ただし、こうした Content-Type を返すサーバーはまれで、実害は小さい。仕様の「空白」がタブ(HTTP の OWS)を含むかも、あわせて決める必要がある。
- 種類(書き手の申告): 文書と実装の違い

### B-009 [部品 Z] 配信中に off() したリスナーも、その回は呼ばれる
- 部品: Z
- 場所: target/src/client.ts:189-198(写しの配列で回す)
- 内容: 1 つ目のリスナーが後ろのリスナーを off しても、同じイベントではその後ろのリスナーが呼ばれる。Node の EventTarget(外したリスナーは呼ばない)とは違う。仕様は決めていない。台帳 (別の指摘)。
- 種類(書き手の申告): その他(実装だけの決定)

### B-010 [部品 Z] off() が不正なイベント名を TypeError にしない
- 部品: Z
- 場所: target/src/client.ts:166-169(`this.#listeners[name]?.delete(...)`)。SPEC.md §1.2「これ以外の名前を渡すと TypeError を投げる」(on に限っていない)
- 内容: `off('foo', f)`、`off('Message', f)`、`off(undefined, f)` は黙って何もしない。打ち間違えた off ではリスナーが外れず呼ばれ続けるのに気づけない。また on/off に 'toString'・'__proto__' などを渡すと TypeError にはなるが、文言が `set.add is not a function` で原因が分からない。台帳 (別の指摘)、(別の指摘)、(別の指摘)(食い違い)、(別の指摘)。
- 種類(書き手の申告): 文書と実装の違い

### B-011 [部品 Y] 空行の前で本文が終わったイベントの retry を取り消すかが決まっていない
- 部品: Y
- 場所: SPEC.md SPEC-54(retry は配信を待たない)、SPEC-56(閉じられていないフィールドは捨てる)。target/src/parser.ts 188〜206 行
- 内容: SPEC-56 は空行で閉じられていないフィールドを捨てるとするが、すでに反映した retry を取り消すかを書いていない。実装は取り消さず、以後の再接続に使う。
- 種類(書き手の申告): 文書が決めていない

### B-012 [部品 Y] fetch が同期に例外を投げると、最初の 'error' が生成の中で出て、利用者に届かない
- 部品: Y
- 場所: target/src/stream.ts 186〜188 行(生成の中で #run を呼ぶ)、352〜368 行(fetch を同期に呼ぶ)。SPEC.md SPEC-17、SPEC-19
- 内容: 実装は createEventStream の中で同期に fetch を呼ぶ。fetch が同期に例外を投げると(差し替えた fetch やテストのモック)、catch から #failAndRetry が同期に走り、最初の 'error' を生成の中で出す。利用者が生成の直後に on('error') で登録しても、最初の 'error' はすでに出た後で、黙って消える。仕様は、最初の接続をいつ始めるか、生成と同じ処理で登録したリスナーが最初のイベントを取りこぼさないかを決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-013 [部品 Y] SPEC-45 の「'closed' の後は 'close' のほかに何も発火しない」と、SPEC-46 の「'closed' にしてから 'error'」が矛盾する
- 部品: Y
- 場所: SPEC.md SPEC-45(本文)と SPEC-46(本文)。target/src/stream.ts 319〜328 行
- 内容: SPEC-45 の本文は言い切っているが、SPEC-46 は閉じる失敗のとき 'closed' にしてから 'error' を発火すると決めている。SPEC-45 の第 3 項は「閉じる失敗の 'error' のリスナーの中」に触れており、例外があることを前提にしているが、本文には例外が書かれていない。実装は SPEC-46 に従い、'closed' の状態で 'error' を出す。
- 種類(書き手の申告): 文書どうしの矛盾

### B-014 [部品 Z] U+0100 以上の文字を含む id を受け取ると、以後の再接続がずっと失敗する
- 部品: Z
- 場所: target/src/client.ts 200-204 行(`#buildHeaders` の `headers.set('last-event-id', ...)`)、213-222 行(fetch の try/catch)。SPEC.md 4 章「再接続と Last-Event-ID」
- 内容: `id: イベント1` のように、Latin-1 の範囲を超える文字を含む id を受け取ると、再接続のときに `Headers#set` が「ByteString に変換できない」という `TypeError` を投げる。`#buildHeaders()` は fetch の引数の中で呼ばれており、try の中にあるので、この例外は `network` エラー(`willReconnect: true`)として扱われる。再接続しても毎回同じ失敗をするので、サーバーにリクエストが届かないまま `connecting` が続き、`retryMs` の間隔でずっと `error` を出し続ける。id はサーバーが決めるので、サーバーが日本語などの id を 1 回送るだけで購読が止まる。利用者から見ると、ネットワークの問題に見えて原因が分かりにくい。WHATWG の EventSource は Last-Event-ID を UTF-8 にして送るので、このような id でも再接続できる。SPEC.md は Last-Event-ID の値の符号化を決めていない。
- 種類(書き手の申告): バグ

### B-015 [部品 Y] 「前の接続が切れた後」が決まっておらず、retry 0 ではサーバー側で接続が重なる
- 部品: Y
- 場所: SPEC.md SPEC-23。target/src/stream.ts 309 行(abort だけで完了を待たない)、73 行
- 内容: SPEC-23 は「再接続は前の接続が切れた後に始める」とするが、「切れた」が何の完了を指すかを決めていない。実装は abort と cancel を呼ぶだけで、ソケットが閉じるのを待たずにタイマーを掛ける。retryMs 0 で 500 と終わらない本文を返すサーバーでは、サーバー側で同時に開いている要求が 2 になった。
- 種類(書き手の申告): 文書が決めていない

### B-016 [部品 Y] 閉じる失敗の 'error' のリスナーの中で close() を呼んでも、残りの 'error' リスナーを呼ぶ
- 部品: Y
- 場所: SPEC.md SPEC-19 最後の項、SPEC-43。target/src/stream.ts 324〜326 行(#emit を通らず invokeListener を直接呼ぶ)
- 内容: SPEC-19 は「リスナーの中で close() が呼ばれたら、同じイベントの残りのリスナーも呼ばない」とし、SPEC-43 は「'closed' の後の close() は何もしない」とする。閉じる失敗の 'error' はすでに 'closed' で出るので、どちらに従うかを仕様が決めていない。実装は残りを呼ぶ。
- 種類(書き手の申告): 文書が決めていない

### B-017 [部品 Y] SPEC-28「タイムアウトは置かない」が成り立たない(Node の fetch の既定の 300 秒で切れる)
- 部品: Y
- 場所: 文書は SPEC-28(「応答のヘッダーを待つ時間にも、無通信の時間にも上限を設けない」)。実装は `target/src/stream.ts` 360 行(fetch に dispatcher を渡さず、undici の既定の `headersTimeout` と `bodyTimeout` 300 秒がそのまま効く)。テストは `test/connect.test.ts` の B-15(400ms 待つだけ)、`test/receive.test.ts` の B-25(500ms 待つだけ)。
- 内容: 応答のヘッダーが 300 秒来ないと fetch が `Headers Timeout Error` で reject し、本文が 300 秒無通信だと読み取りが `Body Timeout Error` で失敗する。どちらも 'error'(kind 'network')を出して再接続する。SPEC-28 の主張と理由(「SSE は長い無通信が正常」「ブラウザも置かない」)と合わない。間隔の長い通知のストリームでは、5 分ごとに余計な 'error' と再接続が起きる。B-15、B-25 のテストは数百ミリ秒しか待たないので、この違いを見つけられない。依存なしで(SPEC-02)上限を外す方法は限られるので、文書の側を直すのか、実装で何かするのかを決める必要がある。
- 種類(書き手の申告): 文書と実装の違い

### B-018 [部品 X] 生成時の検証は通るが fetch が必ず拒む入力で、`'network'` エラーの再接続が無限に続く
- 部品: X
- 場所: SPEC.md SPEC-02(headers の検証)、SPEC-09(url の検証)、SPEC-25、SPEC-34。target/src/index.ts 84〜99 行、124〜132 行、470〜479 行
- 内容: 生成時の検証は、`new URL` の scheme と `new Headers` しか見ていません。そのため、次の入力は同期的な例外にならず、そのまま受け付けられます。しかし Node の fetch は、これらを通信の前に必ず reject します。部品はそれを SPEC-25 のネットワークエラーとして扱うので、3 秒ごとの `'error'` が永久に続きます。 資格情報付きの URL(`http://u:p@host/`) fetch が禁じるポート(例: 6000) undici が拒むヘッダー(`expect`、`transfer-encoding`、`upgrade`、`connection: upgrade`) SPEC-34 は「止める手段は close()、signal、接続の失敗だけ」と定めています。そのため、利用者は `'error'` の `cause` を見て自分で止めるしかありません。WHATWG は「無駄だと分かっている場合は失敗させてよい」としています(SPEC-25 の [W] の根拠の範囲内です)。ところが、SPEC は「回復の見込みがない reject」と「一時的なネットワークエラー」を区別していません。生成時に `SyntaxError`/`TypeError` で弾く選択肢も検討されていません。文書が決めていない点です。
- 種類(書き手の申告): 文書が決めていない

### B-019 [部品 X] fetch が必ず失敗する入力を生成時に通し、'network' として際限なく再接続する
- 部品: X
- 場所: src/index.ts 84〜99 行(parseUrl。検査は解析と scheme だけ)、124〜132 行(validateHeaders。検査は new Headers だけ)、470〜478 行(reject はすべて network として再接続)。仕様は SPEC-09、SPEC-02、SPEC-25、SPEC-34。
- 内容: 資格情報を含む URL(`http://user:pass@host/`)や、Node の fetch(undici)が拒むヘッダー(transfer-encoding、connection: upgrade、expect、keep-alive、upgrade)は、生成時の検証を通ります。そのあと fetch が毎回同期的な理由で reject します。部品はそれを一時的なネットワークエラーとして扱い、再接続間隔ごとに 'error'(kind 'network')を出し続けます。要求はサーバーに 1 度も届かず、止める手段は close() と signal だけです。仕様は、これらの入力を生成時に拒むか、恒久的な失敗として CLOSED にするかを決めていません(台帳 (別の指摘)、(別の指摘)。(別の指摘) と (別の指摘) は SPEC-25 と SPEC-34 のとおり)。
- 種類(書き手の申告): 文書が決めていない

### B-020 [部品 X] `'message'` の引数が全リスナーで共有された書き換え可能なオブジェクトで、リスナーの `this` は undefined
- 部品: X
- 場所: SPEC.md SPEC-04、SPEC-70。target/src/index.ts 588〜592 行、612 行
- 内容: 実装は、1 件のメッセージにつき、普通のオブジェクトを 1 つ作ります。それを、すべての `'message'` リスナーにそのまま渡します。前のリスナーが `m.data` を書き換えたり `m.id` を消したりすると、後のリスナーにはその書き換え後の値が届きます。ブラウザの EventSource(MessageEvent)では、`data` と `lastEventId` は読み取り専用です。また、リスナーは `this` = undefined で呼ばれます(EventSource では `this` は対象のオブジェクトです)。依頼は「EventSource に近い使い心地」を求めています。SPEC は、オブジェクトを共有するのか凍結するのか、`this` を何にするのかを決めていません。
- 種類(書き手の申告): 文書が決めていない

### B-021 [部品 Z] async リスナーの reject は捕まえず、プロセスが落ちる
- 部品: Z
- 場所: target/src/client.ts:189-198(戻り値を無視)。SPEC.md §7
- 内容: §7 は同期の例外をマイクロタスクで投げ直す(既定ではプロセスが落ちる)と決めているが、Promise を返すリスナーの reject は扱いを決めていない。実装は戻り値を無視し、unhandledRejection で終了コード 1 になる。結果は同期の例外と同じなので重さは低とした。台帳 (別の指摘)((別の指摘) は §7 どおり)。
- 種類(書き手の申告): その他(実装だけの決定)

### B-022 [部品 X] 実行環境の前提が破れると、assert が uncaughtException になり、ストリームが途中の状態で止まる
- 部品: X
- 場所: src/index.ts 517 行(`assert(body !== null)`)、563 行(`assert(chunk instanceof Uint8Array)`)、375 行(`.catch(rethrowAsync)`)。仕様は SPEC-90、SPEC-92(前提を置いているだけ)。
- 内容: SPEC-90 と SPEC-92 は前提を置いているだけで、破れたときのことを書いていません。fetch を差し替えて、200 で body が null の Response(テスト用のモックでよく作る `new Response(null, {status:200})`)や、Uint8Array でないチャンクを返すと、assert の例外がそのまま uncaughtException になります。uncaughtException の処理がないプロセスは落ちます。処理があっても、状態は C-REQ か OPEN のまま残り、'error' も 'close' も届きません。再接続もしません(台帳 (別の指摘)、(別の指摘)、追加 (別の指摘))。
- 種類(書き手の申告): 文書が決めていない

### B-023 [部品 Y] リスナーの `this` が undefined(EventSource では対象のオブジェクト)。文書が決めていない
- 部品: Y
- 場所: `target/src/listeners.ts` 67 行(`listener(...args)` で呼ぶので this は undefined)。文書は brief(「ブラウザの EventSource に近い使い心地」)、SPEC-11、SPEC-19。
- 内容: ブラウザの EventSource では、リスナーの `this` はその EventSource になる。そのため `function () { this.close(); }` のような書き方が通る。この部品では `this` が undefined なので、同じ書き方は TypeError になる。例外は SPEC-19 によって uncaughtException に回り、close() も行われない。SPEC は `this` を何にするかを決めていない。依頼は「EventSource に近い使い心地」を求めているので、決めておくべき点。
- 種類(書き手の申告): 文書が決めていない

### B-024 [部品 X] U+00FF を超える文字を含む id では、`headers` の Last-Event-ID で再開できない(渡せないか、二重に符号化される)
- 部品: X
- 場所: SPEC.md SPEC-21、SPEC-22、SPEC-53。target/src/index.ts 165〜174 行、181〜188 行、446 行
- 内容: サーバーの id は、復号した文字列として `message.id` に渡ります(例: `'日本'`)。利用者がこの値を保存し、次回 `headers: { 'last-event-id': id }` で再開しようとすると、`Headers` が U+00FF 超の値を拒むため、`TypeError` で生成に失敗します。回避のつもりで UTF-8 のバイト列を latin1 の文字列にして渡すと、部品が送信時にもう一度 UTF-8 → latin1 を行います。その結果、通信路には二重に符号化されたバイト列が載ります。つまり、ASCII と Latin-1 の範囲外の id では、(別の指摘) の「利用者の Last-Event-ID は最初の要求から送られ」が実用上成り立ちません。SPEC は、`message.id` と `headers` の初期値の表現の違い、および非 Latin-1 の id での再開方法を決めていません。
- 種類(書き手の申告): 文書が決めていない

### B-025 [部品 Z] リスナーの中で close() を呼んでも、同じイベントの残りのリスナーには `close` の後で open/message/error が届く
- 部品: Z
- 場所: target/src/client.ts 189-198 行(`#emit` が登録の写しを最後まで回す)。SPEC.md 6 章「これ以降は、open、message、error は出ない。」、1.3 節
- 内容: `message` リスナーを 2 つ登録し、1 つ目で `close()` を呼ぶ。すると `close` イベントが出た後で、2 つ目のリスナーに同じ `message` が届く。そのとき `readyState` は `'closed'` になっている。`open`、`error`(致命的・再接続のどちらでも)も同じ。SPEC.md 6 章は「これ以降は出ない」と書いており、`close` リスナーで後片付けをする利用者のコードは、片付けた後に `message` を受けることになる。WHATWG の EventSource では同じイベントの残りのリスナーは呼ばれるが、そもそも close イベントがないので、この順序の逆転は起きない。SPEC.md は「同じイベントを、残りのリスナーに配るか」を決めていない。
- 種類(書き手の申告): 文書と実装の違い

### B-026 [部品 Z] 再接続のタイマーと接続がプロセスの終了を妨げる
- 部品: Z
- 場所: target/src/client.ts:314(setTimeout を unref しない)
- 内容: close() を呼ばないと、接続できない相手でもプロセスが終わらない。EventSource 的には自然だが、仕様は決めていない。台帳 (別の指摘)。
- 種類(書き手の申告): その他(実装だけの決定)

### B-027 [部品 Z] Content-Type ヘッダーが 2 つ付いた応答を、致命的なエラーにする
- 部品: Z
- 場所: target/src/client.ts 97-101 行(`isEventStreamContentType`)、244-245 行。SPEC.md 3 章の表「Content-Type の本体部分が text/event-stream」
- 内容: 応答に Content-Type ヘッダーが 2 つあると、fetch の `headers.get('content-type')` は `text/event-stream, text/event-stream` のように、カンマでつないだ値を返す。実装は最初の `;` より前をそのまま比べるので、同じ値が 2 つ並んでいても、`content_type`(`willReconnect: false`)で閉じてしまう。WHATWG Fetch の「extract a MIME type」は、カンマで分けた値のうち最後の正しい MIME 型を採用する。そのため、EventSource はこの応答を受け付ける(Fetch の規則は記憶によるもので、ウェブを見ていないので未確認)。プロキシやフレームワークがヘッダーを二重に付ける場合に起きる。SPEC.md は、ヘッダーが複数あるときの扱いを決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-028 [部品 Z] リスナーの中で close() しても、同じイベントの残りのリスナーに open・message・error が届く
- 部品: Z
- 場所: target/src/client.ts:189-198(`#emit` が写しの配列を最後まで回し、readyState を見ない)。SPEC.md §6「これ以降は、open、message、error は出ない」、§2「open リスナーが呼ばれる時点で、readyState はもう 'open'」、§1.4 willReconnect
- 内容: 1 つ目のリスナーで close() を呼ぶと、close はその場で出る(§2 どおり)が、その後に 2 つ目以降のリスナーへ同じイベントが配られる。利用者から見ると「close の後に message/error/open が来る」。error の場合は willReconnect: true のエラーが closed の状態で届き、open の場合は readyState が 'closed' の状態で open が届く(§2 とも違う)。台帳 (別の指摘)、(別の指摘)、(別の指摘)、(別の指摘)。
- 種類(書き手の申告): 文書と実装の違い

### B-029 [部品 Y] 資格情報つきの URL(`http://user:pass@host/`)を受け付け、無限に再接続を繰り返す
- 部品: Y
- 場所: `target/src/stream.ts` 77〜93 行(`parseArguments`)。文書は SPEC-18。
- 内容: SPEC-18 は url の検査を「URL として解釈できない、または http: と https: 以外」に限っている。fetch は資格情報を含む URL を `TypeError: Request cannot be constructed from a URL that includes credentials` で必ず拒むが、生成時には弾かれない。接続のたびに fetch が reject し、'network'(willRetry true)として永久に再接続する。リクエストはサーバーに届かない。(別の指摘) と同じく、恒久的な失敗が一時的な失敗として扱われる。なお、そのたびに出る 'error' の message と cause に、利用者名とパスワードを含む URL がそのまま入る(下の出力)。ログに書くと資格情報が残る。
- 種類(書き手の申告): 文書が決めていない(実装の結果は永久の再試行)

### B-030 [部品 X] 空白だけの id を受け取ると、値が空の `Last-Event-ID:` ヘッダーを送る(QQ-07 の判断が SPEC にない)
- 部品: X
- 場所: target/src/index.ts 443〜446 行(QQ-07 のコメント)。SPEC.md SPEC-22、SPEC-53、(別の指摘)
- 内容: `id:   ` を受け取ると、「最後のイベント ID」は `'  '` になり(空ではないので)、ヘッダーを付けます。Headers が空白を取り除くため、通信路には値が空の `Last-Event-ID` が載ります。サーバーから見ると、「ヘッダーなし(最初から)」とも「ある ID から再開」とも違う 3 つ目の状態です。一方、`message.id` には `'  '` が入ります。同じように `id:  abc ` では、`message.id` は `' abc '` ですが、送る値は `'abc'` です。SPEC-22 は前後の空白が取り除かれることだけを書いています。空になった場合に付けるかどうかは QQ-07 で決めていますが、その中身は SPEC にありません。(別の指摘) の「空のときは付けない」とも、読み方によっては食い違います。
- 種類(書き手の申告): 文書が決めていない

### B-031 [部品 Z] エラーメッセージと `url` に、URL の資格情報やクエリのトークンがそのまま入る
- 部品: Z
- 場所: target/src/client.ts 221、233、251、293、303 行(メッセージに `this.url` を入れている)、352 行
- 内容: SSE は、ヘッダーを付けられないブラウザに合わせて `?access_token=...` のようにクエリで認証することが多い。この実装は、エラーメッセージのすべてに完全な URL を入れている。`error` をそのままログに出すと、トークンやパスワードがログに残る。資格情報付き URL の場合は、`url` プロパティにもパスワードが残る。SPEC.md はメッセージの中身を決めていない。
- 種類(書き手の申告): その他

### B-032 [部品 X] `options` に関数を渡すと TypeError になるが、SPEC の「オブジェクトでもないとき」からはそう読めない
- 部品: X
- 場所: SPEC.md SPEC-02(QQ-01 の行)。target/src/index.ts 113 行
- 内容: SPEC-02 は「`options` が `undefined` でもオブジェクトでもないとき(`null`、数値など)は `TypeError`」と書いています。JavaScript では関数もオブジェクトです。しかし実装は `typeof options !== 'object'` で判定するので、関数を `TypeError` にします。逆に配列は、オブジェクトとしてそのまま受け付けます。どちらが正しいのか、SPEC の文言からは決まりません。
- 種類(書き手の申告): 文書が決めていない

### B-033 [部品 Z] テストが SPEC.md の区別や境界を確かめていない
- 部品: Z
- 場所: target/test/client.test.ts 172-193 行、SPEC.md 10 章
- 内容: SPEC.md 10 章では、テストが「応答ステータスごとの扱い」や「Last-Event-ID」を確かめることになっている。しかし次の不足がある。 途中でのリセットのテストは `['network', 'disconnected'].includes(code)` で、どちらのコードでも合格になる。SPEC.md 1.4 節と 3 章が決めている `network` と `disconnected` の区別を確かめていない(実際は `network` になる。work/p05 で確認)。 非 ASCII の id((別の指摘)、(別の指摘))、大きな retry((別の指摘))、`off` の名前の検証((別の指摘))、リスナーが複数あるときの close((別の指摘))、3xx の最終応答のテストがない(3xx は work/p13 で SPEC どおりに致命的になることを確認)。
- 種類(書き手の申告): その他

### B-034 [部品 X] 待ちの出口を実行環境の既定に任せる前提が破れたとき、または前提の外にあるときを決めていない
- 部品: X
- 場所: SPEC.md SPEC-29、SPEC-95、§11.4。src/index.ts 470 行(fetch)、538 行(read)。
- 内容: SPEC-29 は、待ちの上限を undici の既定(300 秒)に任せています。次の 3 点は書いていません。 (a) fetch を差し替えたときや、ディスパッチャーのタイムアウトを無効にしたとき。このとき応答待ちの出口は、close() と signal だけになります((別の指摘))。 (b) engines は `>=22` なのに、確かめたのは Node 22.23.4 で 1 回だけです((別の指摘))。 (c) TCP 接続や TLS の握手の段階では、文書にない約 10 秒の接続タイムアウトが効きます((別の指摘))。
- 種類(書き手の申告): 文書が決めていない

### B-035 [部品 Z] stream.url が実行時には書き換えられ、再接続先が変わる
- 部品: Z
- 場所: target/src/client.ts:104(`readonly url` は型だけで、普通のプロパティ)、client.ts:213
- 内容: readyState と lastEventId は getter なので代入で TypeError になるが、url は代入でき、次の再接続はその値へ fetch する。不正な値なら (別の指摘) と同じく network を永久に繰り返す。仕様は読み取り専用かを決めていない。台帳 (別の指摘)。
- 種類(書き手の申告): その他(実装だけの決定)

### B-036 [部品 Z] close() の後も、同じチャンクの残りのブロックで lastEventId と待ち時間が進む
- 部品: Z
- 場所: target/src/client.ts:265-278(onEvent だけ isCurrent() を確かめ、onLastEventId・onRetry は確かめない)。SPEC.md §6、§4「これを使うと、前回の続きから購読し直せる」
- 内容: message リスナーで close() すると残りのイベントは送り出されない(§6 どおり)が、パーサーはチャンクの残りを読み続け、送り出さなかったブロックの id で stream.lastEventId を進める。閉じた後に lastEventId を保存して続きから購読し直すと、受け取っていないイベントを飛ばす。台帳 (別の指摘)、(別の指摘)。
- 種類(書き手の申告): 文書が決めていない(閉じた後の lastEventId の意味)

### B-037 [部品 X] 同じ配信の 1 つ目のリスナーで close() しても、2 つ目以降のリスナーには `'open'`/`'message'`/`'error'` が `'closed'` の状態で届く
- 部品: X
- 場所: target/src/index.ts 602〜618 行(`#emit` が一覧を写して全員を呼ぶ)。SPEC.md SPEC-62、(別の指摘)、(別の指摘)、SPEC-54
- 内容: SPEC-62 は「CLOSED になったあとは `'open'`、`'message'`、`'error'` を配信しません」と定めています(例外は SPEC-24 の 1 回だけです)。(別の指摘) も同じで、(別の指摘) は「`'open'` リスナーの中では readyState が `'open'`」と定めています。しかし実装は、1 つ目のリスナーが `close()` を呼んだあとも、同じ配信の残りのリスナーを呼びます。そのとき readyState は `'closed'` です。SPEC-54 は「1 件ごとに配信の直前に状態を確かめる」と書いており、リスナー単位の確認かどうかは決めていません。EventTarget の慣習(配信中は全員に届ける)に合わせるのなら、SPEC-62、(別の指摘)、(別の指摘) に例外として書く必要があります。合わせないのなら、実装をリスナーごとに確認する形に直す必要があります。テスト(model/properties)は種類ごとにリスナーを 1 つしか登録しないので、この状況を作っていません。実際に、写しの実装を「CLOSED になったら同じ配信の残りのリスナーを呼ばない」形に変えても(work/mutate.mjs の M11)、どのテストも失敗しませんでした。つまり、どちらの振る舞いもテストで固定されていません。
- 種類(書き手の申告): 文書と実装の違い

### B-038 [部品 Y] SPEC-56「空行で閉じられていないフィールドは捨てる」と、retry の即時反映(SPEC-54)の食い違い
- 部品: Y
- 場所: `SPEC.md` SPEC-56(「本文が終わったら、空行で閉じられていないフィールドと、行末のない行は捨てる。配信も last event ID の更新もしない」)、SPEC-54 の retry(「イベントの配信は待たない」)。実装は `target/src/parser.ts` 188〜206 行。テストは `test/parser.test.ts` の B-34b(「retry は配信を待たずに反映済み」)。
- 内容: 行末のある `retry: 50` の後に空行がないまま本文が終わると、実装はその retry を再接続の間隔に使う。WHATWG の手順と SPEC-54 には合う。ただし SPEC-56 の字面(「空行で閉じられていないフィールドは捨てる」)では、この retry も捨てることになる。SPEC-56 が捨てる対象として挙げているのは配信と last event ID の更新だけで、retry を除くとは書いていない。実装とテストは SPEC-54 に従っている。文書の表現を直せば足りる。
- 種類(書き手の申告): 文書どうしの矛盾

### B-039 [部品 Y] 後始末が同期に例外を投げると、close() が例外を投げ、'open' のまま残る
- 部品: Y
- 場所: target/src/stream.ts 268 行(`state.reader.cancel().catch(ignore)`)、73 行(`body.cancel().catch(ignore)`)。SPEC.md SPEC-47「後始末(本文や reader の cancel)の失敗は捨て、どこにも知らせない」、SPEC-40
- 内容: 実装は cancel の reject だけを捨て、同期の例外は捨てない。受信中に close() すると、reader.cancel の同期の例外が close() から外に出る。'closed' に移る前に抜けるので、readyState は 'open' のまま、'close' も出ない。もう一度 close() を呼んでも同じになる。受け入れない応答(404)で body.cancel が同期に投げると、(別の指摘) と同じ未処理の reject になり、'connecting' のまま止まる。本物の fetch の Response では起きず、Response と違う形の物を返す fetch で起きる。
- 種類(書き手の申告): 文書と実装の違い

### B-040 [部品 Y] 制御文字を含む id を受け取ると、以後の再接続がすべて失敗し、回復しない
- 部品: Y
- 場所: target/src/policy.ts 57〜70 行(FORBIDDEN_IN_HEADER_VALUE、encodeLastEventId)と 96 行。SPEC.md SPEC-27、SPEC-54(id は U+0000 だけを除く)
- 内容: サーバーが U+0001〜U+001F(NUL、CR、LF 以外)や U+007F を含む id を送ると、Headers.set は通るが、Node の fetch(undici)が送信のときに「invalid last-event-id header」で要求を拒む。last event ID は再接続をまたいで持ち越すので、以後の再接続はすべてサーバーに届く前に 'network' で失敗し、固定の間隔で永久に繰り返す。購読は二度と回復しない。1 つのサーバーの応答で起きる。仕様は id の文字の制限を U+0000 だけとし、ヘッダーとして送れない値のときを決めていない。実装の到達不能の検査(B-97)も NUL、CR、LF しか見ていない。
- 種類(書き手の申告): 文書が決めていない

### B-041 [部品 Z] SPEC.md の「標準との違い」に載っていない違いがある
- 部品: Z
- 場所: SPEC.md 冒頭(「標準と違う動きをするところは『標準との違い』にまとめた」)、8 章、4 章、1.3 節
- 内容: 冒頭では、標準と違うところは 8 章にまとめたと書いている。しかし、次の違いが 8 章の表にない。 1. 新しい接続のパーサーは、ID のバッファーを「その時点の最後のイベント ID」で始める(4 章、1.3 節、テスト `rec.messages[2]` の `id: 'a2'`)。WHATWG の文面では、解析するストリームごとのバッファーは空文字で始まると読める。そう読むと、再接続後に id のないイベントを最初に送り出した時点で、最後のイベント ID は空に戻る。ブラウザの実装は引き継ぐものが多い、と私は記憶しているが、ウェブを見ていないので未確認。どちらにしても、標準の文面とは違う決定なので、8 章に載せるべきである。 2. 最後のイベント ID の初期値を `options.headers` の `Last-Event-ID` から取ること(EventSource にはない)。 3. 大きすぎる retry を無視すること((別の指摘))。 4. リスナーの例外で、既定ではプロセスが終了すること(7 章)。ブラウザでは例外は報告されるだけで、ページは止まらない。7 章は「捕まえられなかった例外として報告する」と書くが、Node では既定で終了コード 1 でプロセスが終わることを書いていない(work/p10-listener-throw.mjs で `exit code 1` を確認)。
- 種類(書き手の申告): その他

### B-042 [部品 Z] headers の値が undefined だと、文字列 "undefined" を毎回送る
- 部品: Z
- 場所: target/src/client.ts:127(`new Headers(options.headers)`)。SPEC.md §1.1 options.headers
- 内容: `{ 'x-u': undefined }` を渡すと、拒まれずに `x-u: undefined` として送られる(広い側に倒れる)。TypeScript の型では弾けるが、JS からは黙って通る。台帳 (別の指摘)。
- 種類(書き手の申告): 文書が決めていない

### B-043 [部品 X] への補足(判定は変えません)
- 部品: X
- 場所: 
- 内容: 
- 種類(書き手の申告): 

### B-044 [部品 Y] SPEC-19「リスナーの中で close() したら残りのリスナーを呼ばない」が、閉じる失敗の 'error' では成り立たない
- 部品: Y
- 場所: `SPEC.md` SPEC-19 の最後の項目([既定 Q2-18])、SPEC-43、SPEC-46。実装は `target/src/stream.ts` 319〜328 行(`#failAndClose` は `#emit` を使わず、全リスナーを呼ぶ)。テストは `test/close.test.ts` の B-91。
- 内容: SPEC-19 は、リスナーの中で `close()` が呼ばれたら同じイベントの残りのリスナーを呼ばないとする。閉じる失敗の 'error' では、1 つ目のリスナーが `close()` を呼んでも 2 つ目のリスナーが呼ばれる。再接続する失敗の 'error' では呼ばれない。実装の理屈(すでに 'closed' なので close() は何もしない、SPEC-43)は分かるが、利用者から見ると同じ `close()` の呼び出しで振る舞いが変わる。どちらが正しいかを文書が決めていない。テスト B-91 は実装の振る舞い(error2 を呼ぶ)を正としている。
- 種類(書き手の申告): 文書が決めていない(文書どうしの食い違い)

### B-045 [部品 Z] ID のバッファーの初期値を仕様が決めていない
- 部品: Z
- 場所: SPEC.md §4(初期値は headers の Last-Event-ID、「id: があれば更新」)と §5 送り出し手順 1(「ID のバッファーの値で更新」)。実装 parser.ts:52-56、client.ts:265-278
- 内容: §5 の手順 1 は毎回「ID のバッファーの値で」最後のイベント ID を上書きするが、バッファーの初期値が書かれていない。バッファーを '' で始めると、初期値 'abc' や前の接続の ID が、id: のない最初のブロックで '' に消え、§4 の「id: があれば更新」と食い違う。実装はバッファーを最後のイベント ID で始めるので §4 と合う(実装の問題はない)。台帳 (別の指摘)、(別の指摘)。
- 種類(書き手の申告): 文書が決めていない

### B-046 [部品 X] signal に従わない fetch では、OPEN で close() しても本文の読み取りと接続が止まらない
- 部品: X
- 場所: src/index.ts 330〜334 行(OPEN の close() は `controller.abort()` だけ)、549〜552 行と 565〜568 行(CLOSED に気付いても `reader.cancel()` を呼ばずに戻る)。仕様は SPEC-60(OPEN のときは本文の読み取りを中止する)、SPEC-62、(別の指摘)(呼び出し時の globalThis.fetch を使う)。
- 内容: 読み取りの中止を、fetch に渡した signal だけに頼っています。init を組み直して signal を落とすラッパー(ログ用、リトライ用などの fetch の差し替え)を使うと、close() のあとも本文のストリームが取り消されません。readyState は 'closed' になり、'close' も届くので、利用者からは閉じたように見えます。ところがサーバーとの接続は開いたまま残ります。次のチャンクが届いても、ループは cancel せずに抜けるだけなので、ストリームは読まれないまま残ります。「fetch は signal に従う」という前提を仕様は書いておらず、破れたときのことも決めていません。応答前の close()((別の指摘))は discardBody で閉じるので、この問題は OPEN のときだけです。
- 種類(書き手の申告): 文書が決めていない

### B-047 [部品 Z] EventStreamParser を公開しているが、約束がない。end() の後に使うと捨てたブロックの id が生き返る
- 部品: Z
- 場所: target/src/index.ts:14(export)、parser.ts:75-83(end() が ID のバッファーを残す)。SPEC.md §5 見出し、§5 末尾「そのブロックの id: も反映しない」
- 内容: 仕様は EventStreamParser の名前を出すだけで、公開するか、呼び方、end() 後の扱いを決めていない。実装は公開しており、end() の後に push を続けると、捨てたはずの未完ブロックの id が次のイベントに付く。クライアント自身は接続ごとに新しいパーサーを作るので影響しない。台帳 (別の指摘)、(別の指摘)。
- 種類(書き手の申告): 文書が決めていない

### B-048 [部品 X] 受け取った非 ASCII の id で、次のストリームを再開できない
- 部品: X
- 場所: src/index.ts 165〜174 行、181〜188 行。仕様は SPEC-21、SPEC-22、SPEC-02、(別の指摘)。
- 内容: SPEC-21 は「利用者の Last-Event-ID を、最後のイベント ID の初期値にする」と定めています。SPEC-02 は headers を `new Headers` で検証します。SPEC-22 は、送るときに UTF-8→latin1 にします。この 3 つを合わせると、message.id で受け取った「日本」をそのまま渡すと、Headers の検証で TypeError になります。サーバーに届いたときと同じ latin1 の表現を渡すと、もう一度 UTF-8 にかけられ、二重に変換された値が送られます。プロセスを再起動したあとに続きから受け取る手段がありません。部品の中の再接続なら正しく送れます(追加 (別の指摘)。(別の指摘) は SPEC-22 の手順どおり)。
- 種類(書き手の申告): 文書が決めていない

### B-049 [部品 Z] 本文の無受信 300 秒で切断・再接続する(§9「受信がないときのタイムアウトはしない」と違う)
- 部品: Z
- 場所: target/src/client.ts:280-288(fetch の本文を読むだけで、Node の fetch(undici)の既定の bodyTimeout 300 秒に任せている)。SPEC.md §9「受信がしばらくないときのタイムアウト(ハートビートの監視)」はやらない
- 内容: 開いた後に 300 秒何も届かないと、undici が UND_ERR_BODY_TIMEOUT で本文の読み込みを失敗させ、クライアントは error(network)を出して再接続する。仕様は「受信がないときのタイムアウトはしない」と書いており、5 分以上間隔の空くストリーム(キープアライブなし)では、仕様に書かれていない切断と再接続が起きる。台帳 (別の指摘)。
- 種類(書き手の申告): 文書と実装の違い

### B-050 [部品 Z] 前後に空白のある id は、`lastEventId` と実際に送る Last-Event-ID が違う
- 部品: Z
- 場所: target/src/client.ts 128 行、202 行。SPEC.md 4 章
- 内容: `Headers` は値の前後の空白(SP/TAB)を取り除く。そのため `id:  spaced\t` を受け取ると、`stream.lastEventId` と `message.id` は `" spaced\t"` なのに、再接続で送る値は `"spaced"` になる。`options.headers` で渡した初期値も、取り除かれた値が `lastEventId` になる。SPEC.md は「その時点の値を送る」とだけ書いている。サーバーが id を完全一致で照合する場合は、続きから再開できない。
- 種類(書き手の申告): 文書が決めていない

### B-051 [部品 Z] リダイレクトの後も、再接続は元の URL へ向かい、stream.url も元のまま
- 部品: Z
- 場所: target/src/client.ts:213(毎回 this.url へ fetch)
- 内容: 307 で別の URL に転送されても、再接続のたびに元の URL から転送をやり直す。stream.url は作成時の値。別オリジンへの転送では Authorization は落ち、独自ヘッダーは送られる(undici の動き)。仕様は決めていない。台帳 (別の指摘)、(別の指摘)、(別の指摘)。
- 種類(書き手の申告): その他(実装だけの決定)

### B-052 [部品 X] `npm test` が失敗する(テストが読む ledger.md と questions-2.md が成果物にない)
- 部品: X
- 場所: target/test/ledger-coverage.test.ts 10、36、43、48 行。brief.md「テスト(npm test で動く)」。SPEC.md §10 末尾
- 内容: ledger-coverage.test.ts は、パッケージ直下の `ledger.md` と `questions-2.md` を読みます。しかし、どちらも target/ にありません。そのため 3 件のテストが ENOENT で失敗し、`npm test` は失敗で終わります。依頼の「npm test で動く」を満たしていません。また SPEC §10 の「台帳のすべての行(B-xx)… について…機械的に確かめます」も、成果物の中では成り立っていません。
- 種類(書き手の申告): その他(成果物の欠け)

### B-053 [部品 Z] `off()` に知らないイベント名を渡しても TypeError にならない。`on('toString')` などは関係のないメッセージで落ちる
- 部品: Z
- 場所: target/src/client.ts 158-169 行。SPEC.md 1.2 節「イベント名は open、message、error、close の 4 つ。これ以外の名前を渡すと TypeError を投げる。」
- 内容: SPEC.md は、決められた 4 つ以外の名前で TypeError を投げると書いており、`on` だけに限っていない。実装の `off('foo', f)` は何もせずに戻る。また、リスナーの表をふつうのオブジェクトの添字で引いているので、`on('toString', f)`、`on('__proto__', f)` は「Unknown event name」ではなく `set.add is not a function` で失敗し、`off('toString', f)` は `this[#listeners][name]?.delete is not a function` という TypeError になる。`off('foo')` は投げず、`off('toString')` は投げるので、扱いがそろっていない。型付きで使うなら起きないが、JS から使う場合に問題になる。
- 種類(書き手の申告): 文書と実装の違い

### B-054 [部品 Y] `npm test` が失敗する(台帳 `ledger.md` がない)
- 部品: Y
- 場所: `target/test/ledger-coverage.test.ts` 7〜10 行。文書は SPEC-04(「テストは npm test で動く」)、brief(「テスト(npm test で動く)」)。
- 内容: テストの 1 つが、作業フォルダの `ledger.md` を読み、台帳の全行にテストがあるかを調べる。成果物に `ledger.md` がないため ENOENT で失敗し、`npm test` が終了コード 1 で終わる(150 件中 149 件成功、1 件失敗)。brief が求める成果物は SPEC.md、src/、テストだけなので、成果物の外の文書に依存するテストは、成果物だけでは通らない。
- 種類(書き手の申告): バグ(成果物の不備)

### B-055 [部品 Z] 末尾の区切られていないブロックの retry: は反映される(SPEC.md は id についてだけ書いている)
- 部品: Z
- 場所: target/src/parser.ts 153-158 行(retry をすぐ通知する)、75-83 行。SPEC.md 5 章「ストリームの終わりに…残っていたら捨てる。そのブロックの id: も反映しない。」
- 内容: 空行で区切られる前に終わったブロックの `id:` は捨てるが、同じブロックの `retry:` は待ち時間に反映される。WHATWG でも retry はその行を読んだ時点で反映するので、実装の動きは標準どおり。ただ、SPEC.md の「捨てる」「id も反映しない」という書き方は、ブロック全体を無効にするように読める。retry の扱いを書いていない。
- 種類(書き手の申告): 文書が決めていない

### B-056 [部品 Y] SPEC.md が、渡されていない文書を根拠として参照している
- 部品: Y
- 場所: `SPEC.md` 冒頭の「状態」と「出典の記法」、全体の [決まり]、[補 A-xx]、[決定 Q-xx]、[既定 Q2-xx]、SPEC-11〜SPEC-61 の各所。実装の注釈の B-xx(`ledger.md`)。
- 内容: 仕様の根拠として `questions.md`((別の指摘)〜(別の指摘))、`questions-2.md`(Q2-01〜)、`assumptions.md`(A-01〜)、`ledger.md`、「作業の決まり」を挙げるが、どれも成果物に入っていない。とくに [既定 Q2-xx] は「確認待ち」と明記されている(出典の記法の表)のに、どの項目が未確認のまま実装に入ったのかを、成果物の中で確かめる手段がない。SPEC-01〜SPEC-03 の [決まり](ESM、依存なし、入口の場所)も、元の決まりを見られない。仕様単体で読んで、決定済みのものと未確認のものを区別できない。
- 種類(書き手の申告): その他(文書の不備)

### B-057 [部品 Y] 長い id を受け取ると、再接続で 431 になり購読が終わる
- 部品: Y
- 場所: SPEC.md SPEC-24(431 は「閉じる」)、SPEC-26、SPEC-58。target/src/policy.ts 96 行
- 内容: id の長さに上限がなく、そのまま Last-Event-ID で送る。Node の http サーバーの既定のヘッダーの上限を超える id(20KB で確認)を受け取ると、再接続で 431 が返り、SPEC-24 で閉じる。サーバー自身の送った id で購読が終わるのが意図どおりかを、仕様は決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-058 [部品 Y] options に関数を渡すと TypeError になる(SPEC-18 の「object でない」の範囲が決まっていない)
- 部品: Y
- 場所: `target/src/stream.ts` 99〜101 行(`typeof options !== 'object'`)。文書は SPEC-18。
- 内容: JavaScript では関数も object だが、実装は `typeof` で判定し、関数を「object でない」として TypeError にする。配列は受け付ける。WebIDL の辞書(ブラウザの EventSource の第 2 引数)は関数を受け付ける。SPEC-18 の「object でない(null、数値、文字列など)」は、関数をどちらに含めるかを決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-059 [部品 X] CommonJS からパッケージ名で `require` できない(`exports` に `import` 条件しかない)
- 部品: X
- 場所: target/package.json 8〜13 行。SPEC.md SPEC-08
- 内容: `exports` には `types` と `import` しかありません。Node 22 は ESM を `require()` で読めますが(require(esm))、このパッケージを CommonJS のコードから `require('sse-event-stream')` すると、`ERR_PACKAGE_PATH_NOT_EXPORTED` になります。TypeScript の CommonJS 設定のプロジェクトからも使えません。SPEC-08 は「ESM」とだけ書いています。CommonJS の利用者を対象外にするのかを決めていません。依頼は「Node 22 で動く…TypeScript で」としか書いていません。
- 種類(書き手の申告): 文書が決めていない

### B-060 [部品 X] async リスナーが reject すると unhandledRejection になり、プロセスが落ちる
- 部品: X
- 場所: src/index.ts 609〜617 行(戻り値の Promise を扱わない)。仕様は SPEC-74(「async リスナーが返す Promise は待ちません」)。
- 内容: 同期の例外は SPEC-74 で「uncaughtException になる」と決めています。一方、async リスナーの Promise が reject したときの扱いは書いていません。実装は戻り値を捨てるので、Node の既定の動き(unhandledRejection でプロセスを終える)になります(台帳 (別の指摘))。
- 種類(書き手の申告): 文書が決めていない

### B-061 [部品 X] 制御文字を含む id を 1 度受け取ると、以後の再接続がすべて失敗し、二度と回復しない
- 部品: X
- 場所: target/src/index.ts 440〜455 行(`#requestHeaders`)、470 行(`fetch`)、476〜477 行(B-13b)。parser.ts 138〜145 行(id の受理条件)。SPEC.md SPEC-22、SPEC-25、SPEC-49。test/helpers/fake-network.ts 27 行
- 内容: SPEC-49 では、id は U+0000 を含まなければ受理されます。そのため、U+0001〜U+0008、U+000B〜U+001F、U+007F などの制御文字を含む id も「最後のイベント ID」になります。`Headers` はこの値を受け付けますが、Node 22 の fetch(undici)は、通信に載せる時点で `invalid last-event-id header` として reject します。部品はこの reject を SPEC-25 の「ネットワークエラー」として扱い、再接続します。ところが「最後のイベント ID」は、接続が成功しないと変わりません。そのため、以後のすべての要求が送信前に失敗し、`'error'`(kind `'network'`)が再接続間隔ごとに永久に続きます。サーバーには 1 件も要求が届かないので、サーバー側から回復させる手段もありません。利用者が `headers` で渡した `Last-Event-ID` に制御文字が入っていた場合も同じで、1 度も接続できません。コード中のコメント(B-13c「request headers are always constructible」)は `Headers` が作れることしか見ていません。テストの偽の fetch は `new Headers(init.headers)` しか行わず、undici の検証を再現していません。そのため、(別の指摘) の性質テスト(`unit: 'binary'` で制御文字を生成)が、この問題を「正しい」と判定しています。test/ledger.test.ts 283〜293 行の B-13c のテストは、`\u0001` を含む id で「要求ヘッダーを組み立てられる」ことを、偽の fetch の上で確かめているだけです。実際の fetch で通るかは見ていません。SPEC §11.3 は「偽の fetch が実際の fetch と同じに振る舞うこと」を platform.test.ts で確かめたと書いています。しかし確かめているのは中止と本文のエラーだけで、ヘッダー値の検証の違いは確かめていません。
- 種類(書き手の申告): バグ

### B-062 [部品 X] サーバーの id の長さに上限がなく、次の要求が 431 になると恒久的に CLOSED になる
- 部品: X
- 場所: src/parser.ts 138〜145 行、src/index.ts 440〜455 行。仕様は SPEC-49、SPEC-22、SPEC-24(a)。
- 内容: id の長さに上限はなく、受け取った値をそのまま Last-Event-ID に載せます。サーバー(Node の http の既定は 16 KB)がヘッダーの大きさで 431 を返すと、それは SPEC-24(a) の「接続の失敗」なので、以後は再接続しません。長い id を切り詰めるのか、送らないのか、失敗にするのかを、仕様は決めていません(台帳 (別の指摘)。(別の指摘) は SPEC-24(a) のとおり)。
- 種類(書き手の申告): 文書が決めていない

### B-063 [部品 X] 改行や空行が来ない本文で、行とデータのバッファが際限なく大きくなる
- 部品: X
- 場所: src/parser.ts 85 行(`#partialLine += ...`)、136 行(`#dataBuffer += ...`)。仕様は SPEC-29、SPEC-52、§11.4(「待ちには上限」は 300 秒で満たされる)。
- 内容: 1 行の長さにも、データバッファの大きさにも上限がありません。改行のないバイト列や、空行の来ない data 行が届き続けると、メモリが増え続けます。バイトは届き続けるので、実行環境の無通信タイムアウト(300 秒)にもかかりません。出口は close() と signal だけで、'message' は 1 件も出ません。仕様は上限も、上限を超えたときの扱いも決めていません。§11.4 の「待ちの上限は 300 秒で満たされる」という書き方は、この場合には当たりません(台帳 (別の指摘)、(別の指摘)、(別の指摘))。
- 種類(書き手の申告): 文書が決めていない

### B-064 [部品 Z] retry の値が 2^53 を超えると黙って無視される(SPEC.md に書いていない)
- 部品: Z
- 場所: target/src/parser.ts 154-157 行(`Number.isSafeInteger`)。SPEC.md 5 章「retry: 値が ASCII 数字だけ(1 文字以上)のときに限り、再接続の待ち時間にする」
- 内容: SPEC.md と WHATWG では、ASCII 数字だけの値は待ち時間として採用する。実装は `Number.isSafeInteger` でない値(例: `retry: 99999999999999999999`)を捨てる。SPEC.md にこの条件はない。(別の指摘) とあわせて、大きな値をどう扱うかを SPEC.md で決める必要がある。
- 種類(書き手の申告): 文書と実装の違い

### B-065 [部品 Z] retry / retryMs が 2147483647 を超えると、1ms 間隔の再接続ループになる
- 部品: Z
- 場所: target/src/client.ts 314-318 行(`setTimeout(..., this.#retryMs)`)、344-348 行(`retryMs` の検証)、target/src/parser.ts 153-158 行。SPEC.md 1.1 節、4 章
- 内容: Node の `setTimeout` は 2^31-1ms を超える値を受け取ると `TimeoutOverflowWarning` を出し、1ms に置き換える。サーバーが `retry: 3000000000`(約 35 日)のような大きな値を送ってくると、待ち時間が 1ms になる。サーバーが接続をすぐ閉じる場合は、毎秒数百回の再接続をして、そのたびに警告も出る。「長く待て」という指示が「すぐ再接続」になり、サーバーに負荷を与える。`options.retryMs: 2 ** 31` も検証を通り、同じことが起きる。SPEC.md は `retryMs` について「有限で負でない」ことしか決めておらず、上限の扱い(切り詰める、拒否する)を決めていない。
- 種類(書き手の申告): バグ

### B-066 [部品 Z] 公開している `EventStreamParser` は、SPEC.md に API として書かれていない。end() の後に使い続けると、捨てたはずのブロックの id が反映される
- 部品: Z
- 場所: target/src/index.ts 14 行、target/src/parser.ts 75-83 行。SPEC.md 1 章、5 章
- 内容: index.ts は `EventStreamParser`、`ParsedEvent`、`ParserCallbacks` を公開している。しかし SPEC.md 1 章の API には書かれておらず、5 章で名前が出るだけである。コンストラクター、`push`、`end`、`lastEventId`、コールバック(`onLastEventId` は値が変わったときだけ呼ばれる、など)の約束がない。さらに `end()` はデータとイベント名のバッファーを空にするが、ID のバッファーは空にしない。end() の後に同じパーサーへ `push` すると、捨てたブロックの `id:` が次の送り出しで反映される。今のクライアントは接続ごとにパーサーを作り直すので影響しない。
- 種類(書き手の申告): 文書が決めていない

### B-067 [部品 Y] SPEC-28「待ち時間に上限を設けない」に反し、Node の fetch の 300 秒で切れて 'error' と再接続を出す
- 部品: Y
- 場所: SPEC.md SPEC-28(理由と注意を含む)。target/src/stream.ts 360 行(fetch)、428 行(reader.read。B-15、B-25 のコメント)
- 内容: SPEC-28 は、応答のヘッダーを待つ時間にも無通信の時間にも上限を設けないとし、TCP の半開きでは止まったまま気づけないと注意している。実際は Node 22 の fetch(undici)の既定の headersTimeout と bodyTimeout(300 秒)が掛かる。ヘッダーが 300 秒来なければ fetch が reject し、受信中に 300 秒無通信なら read が失敗する。どちらも 'error'(kind 'network'、willRetry: true)を出して再接続する。SSE の長い無通信を正常とする仕様の前提と違い、無通信のストリームでは 5 分ごとに 'error' と 'open' が出る。半開きについての注意も事実と違う(300 秒で気づく)。実装は上限を外していない。既存のテスト B-15、B-25 は短い待ちしか試していない。
- 種類(書き手の申告): 文書と実装の違い

### B-068 [部品 X] Content-Type が重複したりカンマで並んだりすると、Fetch の MIME 型の抽出と違う判定になり、接続を失敗させる
- 部品: X
- 場所: SPEC.md SPEC-23、SPEC-24(b)。target/src/index.ts 195〜207 行(QQ-08 のコメント)
- 内容: SPEC-23 は「Content-Type の MIME 型の本体(essence)」で判定すると書き、根拠を [W] としています。WHATWG/Fetch の「extract a MIME type」は、カンマで並んだ値を分け、有効な値を順に処理します。そのため `text/event-stream, text/event-stream`(同じヘッダーが 2 回送られた場合)や `text/html, text/event-stream` は `text/event-stream` になります。実装は、全体を 1 つの値として扱い(QQ-08)、`'content-type'` の失敗として閉じます。再接続もしません。この判断は SPEC 本文になく((別の指摘))、[W] とも違います。
- 種類(書き手の申告): 文書と実装の違い

### B-069 [部品 Z] `options.headers` の扱いのうち、SPEC.md が決めていないところがある(同期 TypeError、Last-Event-ID が複数)
- 部品: Z
- 場所: target/src/client.ts 127-129 行。SPEC.md 1.1 節(TypeError の条件)、4 章(Last-Event-ID の初期値)
- 内容:  1. 不正なヘッダー名や値(Latin-1 を超える文字など)を渡すと、`new Headers()` が同期的に TypeError を投げる。動きとしては妥当だが、SPEC.md 1.1 節の「同期的に TypeError を投げる」条件には入っていない。初期値の `Last-Event-ID: 日本` は作成時に拒否されるのに、サーバーから受け取った同じ値は再接続を止める((別の指摘))。扱いがそろっていない。 2. 配列で `Last-Event-ID` を 2 回渡すと、`Headers` がカンマでつないで `"a, b"` を最後のイベント ID にし、そのまま送る。SPEC.md 4 章は「Last-Event-ID の値」としか書いていない。
- 種類(書き手の申告): 文書が決めていない

### B-070 [部品 Y] 制御文字を含む id を一度受け取ると、以後の再接続がすべてサーバーに届かずに失敗し続ける
- 部品: Y
- 場所: `target/src/policy.ts` 57〜70 行(`FORBIDDEN_IN_HEADER_VALUE`、`encodeLastEventId`)、96 行。`target/src/stream.ts` 360〜368 行(fetch の reject をすべて 'network' として再接続)。文書は SPEC-27、SPEC-54、SPEC-26 の表。
- 内容: id の値は U+0000 を含まなければ受け入れられ(SPEC-54)、そのまま Last-Event-ID に入る(SPEC-26、SPEC-27)。ところが U+0001〜U+0008、U+000B、U+000C、U+000E〜U+001F、U+007F を含む値は、`Headers` には入るが、Node の fetch(undici)が送る段階で `InvalidArgumentError: invalid last-event-id header` として拒む。実装はこれを「ネットワークの失敗」として再接続するが、last event ID は変わらないので、次の fetch も同じ理由で失敗する。結果として、サーバーが一度そういう id を送っただけで、ストリームは二度とサーバーにつながらず、retry の間隔で 'error'(kind 'network'、willRetry true)を永久に出し続ける。利用者には「ネットワークの失敗」に見え、原因が分からない。`encodeLastEventId` の assert とその注釈は「NUL、CR、LF だけを気にすればよい」としており、この前提が誤り。SPEC-27 も「送られるバイトはブラウザと同じ」とだけ書き、送れない値の扱いを決めていない。
- 種類(書き手の申告): バグ(あわせて、文書が決めていない)

### B-071 [部品 X] 仕様が参照する文書が成果物になく、npm test が失敗し、定義のない記号が残る
- 部品: X
- 場所: SPEC.md §1(assumptions.md、questions.md、questions-2.md)、§9(A-10)、§10(ledger.md §2 のマス、E1〜E14)、§11.4(規約 7)。test/ledger-coverage.test.ts 10、36、43、48 行。
- 内容: SPEC.md の決定の根拠([回答 Q-xx]、[回答 QQ-xx])と、§10 の「対象」列(E1〜E14 のマス)は、渡されていない文書を参照しています。そのため決定の中身を確かめられません。「規約 7」も定義されていません。さらに brief.md は「テスト(npm test で動く)」を求め、SPEC.md §10 は「ledger-coverage が機械的に確かめる」と書いています。ところが、そのテストが読む ledger.md と questions-2.md が target にないので、`npm test` は失敗します(台帳 (別の指摘)、(別の指摘)、(別の指摘)、追加 (別の指摘))。
- 種類(書き手の申告): 文書と実装の違い((別の指摘)、(別の指摘) は文書が決めていない)

### B-072 [部品 Z] close() の後も、同じチャンクに残っていた id:/retry: が反映され、`lastEventId` が変わる
- 部品: Z
- 場所: target/src/client.ts 265-278 行(`onRetry`、`onLastEventId` は `isCurrent()` を見ない)、286 行。SPEC.md 6 章
- 内容: `message` リスナーで `close()` を呼んでも、パーサーはそのチャンクの残りを最後まで処理する。`onEvent` は `isCurrent()` で止まるが、`onLastEventId` と `onRetry` は止まらない。そのため、閉じた後で `stream.lastEventId` が変わる。閉じた時点の `lastEventId` を保存して次回の購読に使う利用者(SPEC.md 4 章「前回の続きから購読し直せる」)は、受け取っていないイベントの id を保存してしまうことがある。
- 種類(書き手の申告): バグ

### B-073 [部品 Y] 直らない fetch の失敗を 'network' として際限なく再接続する
- 部品: Y
- 場所: target/src/stream.ts 361〜368 行(fetch の catch。すべての reject を kind 'network'、willRetry: true にする)。SPEC.md SPEC-30「fetch がネットワークの理由で reject した」、SPEC-18(生成時の検査)
- 内容: SPEC-30 は「ネットワークの理由」の reject だけを再接続と決め、それ以外の reject を決めていない。実装は理由を見分けず、すべてを 'network' で再接続する。そのため、資格情報入りの url、fetch が拒むヘッダー(expect、upgrade、keep-alive、transfer-encoding)、TLS の失敗、生成の後に fetch が消えたとき、のどれも、生成は通り、要求は一度もサーバーに届かず、固定の間隔で永久に 'error' と再接続を繰り返す。利用者の 1 つの操作(url や headers の指定)で再接続が止まらなくなる。あわせて、資格情報入りの url では EventStreamError の message に user:pass がそのまま出る((別の指摘))。
- 種類(書き手の申告): 文書が決めていない

### B-074 [部品 X] 送信が 300 秒止まると、切れていない接続も `'error'` を出して張り直す(EventSource と違う)
- 部品: X
- 場所: SPEC.md SPEC-29、SPEC-95、§11.4。target/src/index.ts 536〜546 行
- 内容: SPEC-29 は、独自のタイムアウトを置かず、undici の既定(本文の無通信 300 秒)に任せると決めています。そのため、ハートビートを送らないサーバーで 5 分以上イベントがないと、接続がまだ生きていても、本文の読み取りエラー(kind `'stream-error'`)として `'error'` を配信し、張り直します。依頼は「ブラウザの EventSource に近い使い心地」と「接続が切れたら自動で再接続」を求めています。ブラウザの EventSource には、このような無通信の時間切れはありません。また、切れていない接続を切るのは依頼の範囲の外です。SPEC は、この差を利用者に見える振る舞いとして書いていません(待ちの上限の話としてしか扱っていません)。この時間は、公開 API からは変えられません。延ばすことも無効にすることもできません。`signal` で短くすることしかできません。また、§9 はこの値を実行環境の「保証」として扱っています。しかし実際は undici の既定値で、package.json の `engines` は `>=22` です。そのため、Node の版が変わったときにこの前提を確かめる仕組みは `npm test` にありません(遅いテストは手で実行するものです)。
- 種類(書き手の申告): その他(依頼の「EventSource に近い」との差。仕様には書かれているが、利用者への影響が書かれていない)

### B-075 [部品 Z] Latin-1 範囲の文字を含む id が、UTF-8 ではなく 1 バイトずつ Last-Event-ID として送られる
- 部品: Z
- 場所: target/src/client.ts 202 行。SPEC.md 3 章、4 章(どちらも符号化を決めていない)
- 内容: `id: café` を受け取ると、再接続のときの `Last-Event-ID` が `63 61 66 e9`(Latin-1)で送られる。UTF-8(`63 61 66 c3 a9`)ではない。ストリームは UTF-8 として読んでいるので、サーバーが UTF-8 として読むと、別の id(不正なバイト列)を受け取ることになり、続きから正しく再開できない。WHATWG の EventSource は UTF-8 にして送る。(別の指摘) と同じ所が原因(ヘッダー値を文字列のまま `Headers` に入れている)。SPEC.md も符号化を決めていない。
- 種類(書き手の申告): 文書が決めていない(実装は標準と違う動き)

### B-076 [部品 Z] 送れない要求(恒久的な失敗)を network として、要求ゼロのまま永久に再試行する
- 部品: Z
- 場所: target/src/client.ts:211-223(要求を組み立てる段階の例外も fetch の失敗として network にまとめる)、client.ts:200-204(Last-Event-ID を Headers に入れる)、client.ts:334-353(作成時の検査)。SPEC.md §3 表「fetch が例外を投げた → network で再接続」、§4「再接続の回数に上限はない」
- 内容: 次の場合、要求は一度もサーバーに届かず、retry 間隔で error(network, willReconnect: true)を出し続ける。出口は close() と中止だけ。(a) サーバーが `id: 日本語` のように Latin-1 外の id を送った(Headers が ByteString に変換できない。1 つのサーバー応答で以後の購読が永久に死ぬ)、(b) URL に資格情報がある、(c) fetch が禁止するポート(6000 など)やポート 0、(d) 利用者のヘッダーに transfer-encoding・expect・upgrade・keep-alive がある。仕様は「fetch の例外は一時的な失敗」と前提を置くだけで、恒久的な失敗を書いていない。台帳 (別の指摘)、(別の指摘)、(別の指摘)、(別の指摘)、(別の指摘)(未決)、(別の指摘)(手順どおり)。
- 種類(書き手の申告): 文書が決めていない

### B-077 [部品 X] 5xx/408/429 の本文の cancel を待たずに再接続するため、同時に 2 本の接続ができる
- 部品: X
- 場所: src/index.ts 220〜228 行(discardBody は cancel を投げっぱなしにする)、488〜494 行、395〜397 行。仕様は SPEC-28(同時に存在する接続は常に 1 つ以下)、SPEC-24b、(別の指摘)。
- 内容: 503 などの応答の本文が終わっていないとき、部品は cancel を呼ぶだけで、完了を待たずに再接続の手順へ進みます。再接続間隔が短いと(retryMs 0、またはサーバーの `retry: 0`)、前の応答がまだ開いている間に次の要求がサーバーに届き、接続が 2 本になります。SPEC-28 が約束する「常に 1 つ以下」を黙って破ります(台帳 (別の指摘))。
- 種類(書き手の申告): 文書と実装の違い

### B-078 [部品 Z] 配送中に off() で外したリスナーにも、その回のイベントが届く(SPEC.md に書いていない)
- 部品: Z
- 場所: target/src/client.ts 189-198 行。SPEC.md 1.2 節
- 内容: `#emit` は登録の写しを回すので、配送中に `off()` で外したリスナーも、その回は呼ばれる。これは Node の `EventEmitter` の動きで、ブラウザの `EventTarget`(外したリスナーは呼ばれない)とは違う。SPEC.md は「EventSource に近い」としているが、この点を決めていない。(別の指摘) と同じ所が原因。
- 種類(書き手の申告): 文書が決めていない

### B-079 [部品 Y] fetch が受け付けない利用者の headers が生成時に弾かれず、無限に再接続を繰り返す
- 部品: Y
- 場所: `target/src/stream.ts` 106〜114 行(`new Headers(opts.headers)` だけで検査)、360〜368 行。文書は SPEC-18(「headers が `new Headers(headers)` で受け付けられない: TypeError」)と SPEC-30(「fetch がネットワークの理由で reject した」)。
- 内容: `Headers` は受け付けるが fetch(undici)が送る段階で拒むヘッダーがある。値に制御文字(例 `'x-test': 'a\u0001b'`)、`Transfer-Encoding`、`Expect` など。生成時には何も投げず、接続のたびに fetch が reject し、実装はそれを 'network' として再接続し続ける。リクエストは一度もサーバーに届かない。SPEC-30 は「ネットワークの理由で」としているが、何がネットワークの理由かを決めておらず、実装は fetch の reject をすべてネットワークの理由として扱う。設定の誤りという恒久的な失敗が、利用者には一時的な失敗(willRetry: true)として届く。
- 種類(書き手の申告): 文書が決めていない(実装の結果は永久の再試行)

### B-080 [部品 Y] 公開 API が SPEC §2 より多い(DEFAULT_RETRY_MS、EventStreamError のコンストラクター、型の別名)
- 部品: Y
- 場所: `target/src/index.ts`、`target/src/errors.ts` 20 行。文書は SPEC §2、SPEC-61。
- 内容: `src/index.ts` は SPEC にない `DEFAULT_RETRY_MS`、`EventStreamHeadersInit`、`EventStreamErrorKind`、`EventName`、`EventStreamListeners`、`EventStreamMessage`、`ReadyState` も公開する。`EventStreamError` は `new EventStreamError(message, { kind, willRetry, status?, cause? })` で利用者も作れる。SPEC §2 はコンストラクターの形を決めていない。公開した以上、互換性を保つ対象になるが、文書にない。また `name` はインスタンスの列挙可能な自分のプロパティになり(`Object.keys` が `['name','kind','willRetry','status']`)、標準の Error(`name` はプロトタイプにあり列挙されない)と違う。
- 種類(書き手の申告): 文書と実装の違い

### B-081 [部品 X] の記述の訂正(判定は変えません)
- 部品: X
- 場所: 
- 内容: 
- 種類(書き手の申告): 

### B-082 [部品 Z] 公開するパッケージで、source map が含まれていない src/ を指しており、公開前にビルドする仕組みもない
- 部品: Z
- 場所: target/package.json(`files: ["dist", "SPEC.md"]`、scripts)、target/tsconfig.build.json(`sourceMap: true`)、target/.gitignore(`dist/`)
- 内容: dist/*.js.map の `sources` は `../src/client.ts` を指しており、`sourcesContent` もない。しかし `files` に src/ が入っていないので、公開した後は source map が働かない。また、dist/ は .gitignore で除外されているのに、`prepare` や `prepublishOnly` のような、公開前にビルドするスクリプトがない。きれいなチェックアウトから `npm publish` すると、dist のないパッケージになる。brief は公開を求めていないので、重さは低い。
- 種類(書き手の申告): その他

### B-083 [部品 Z] 何度試しても成功しない fetch の失敗も `network` として扱われ、ずっと再接続する
- 部品: Z
- 場所: target/src/client.ts 219-222 行、334-353 行(`createEventStream` の検証)。SPEC.md 1.1 節(TypeError の条件)、3 章の表「fetch が例外を投げた → network、再接続」
- 内容: 次の場合は fetch が毎回同じ理由で失敗する。それでも `network`(`willReconnect: true`)として、`retryMs` の間隔でずっと再接続する。 資格情報付きの URL(`http://user:pass@host/`)。SPEC.md 1.1 節の検証は通る(http の絶対 URL なので)が、Node の fetch は `Request cannot be constructed from a URL that includes credentials` で必ず失敗する。 undici が受け付けないヘッダー(`Connection: foo`、`Transfer-Encoding`、`Expect`)。`new Headers()` は通るので、作成時の同期 TypeError にならない。 リダイレクトの上限を超えた場合(`redirect count exceeded`)。リダイレクトのループは、再接続のたびに約 20 件のリクエストをサーバーに送る。 SPEC.md は fetch の例外をすべて「DNS 失敗、接続拒否など」の一時的な失敗として再接続すると決めており、設定の誤りのような恒久的な失敗を区別していない。利用者は `error` を見ないと気づけない。
- 種類(書き手の申告): 文書が決めていない

### B-084 [部品 Y] Content-Type の「前後の空白」に JavaScript の trim を使い、NBSP なども取り除く。Content-Type が 2 つあると閉じる
- 部品: Y
- 場所: `target/src/policy.ts` 42〜53 行(`essence.trim()`)。文書は SPEC-25。
- 内容: (1) SPEC-25 は「前後の空白を除き」とだけ書き、どの文字が空白かを決めていない。実装は `String.prototype.trim()` で、U+00A0(NBSP)など Unicode の空白も取り除く。HTTP の値としてあり得る `text/event-stream\xA0` を受け入れる。WHATWG の MIME 型の解釈で取り除くのは HTTP の空白(空白、タブ、CR、LF)だけ。(2) 応答に Content-Type が 2 行あると、`Headers.get` が `text/event-stream, text/event-stream` とつなぐので、一致せずに閉じる。Fetch の「MIME 型の取り出し」は複数の値を扱える。どちらも文書が決めていない。実害は小さい。
- 種類(書き手の申告): 文書が決めていない

### B-085 [部品 X] 行とデータのバッファに上限がなく、改行を送らないサーバーでメモリが際限なく増える
- 部品: X
- 場所: target/src/parser.ts 85 行(`#partialLine +=`)、136 行(`#dataBuffer +=`)。SPEC.md §6(上限の定めがない)
- 内容: 改行のない応答や、空行が来ない `data:` 行の連続を、部品はそのまま全部ためます。SPEC-29 は待ち時間の上限を実行環境に任せると明記しています。しかし、量の上限には触れていません。悪意のある、または壊れたサーバーで、プロセスのメモリを使い切るおそれがあります。
- 種類(書き手の申告): 文書が決めていない

### B-086 [部品 Y] SPEC-45 と SPEC-46 が矛盾する(閉じる失敗の 'error' は 'closed' の後に出る)
- 部品: Y
- 場所: `SPEC.md` SPEC-45(「'closed' になった後は、'close' のほかに何も発火しない」)、SPEC-46(「readyState を 'closed' にしてから 'error'(willRetry: false)を発火し、続けて 'close' を発火する」)。実装は `target/src/stream.ts` 319〜328 行。
- 内容: SPEC-46 のとおり、閉じる失敗(4xx、204、Content-Type の不一致など)では、readyState が 'closed' になった後に 'error' が出る。これは SPEC-45 の見出しの文と矛盾する。SPEC-45 の 3 つ目の項目は「閉じる失敗の 'error' のリスナーの中」に触れており、例外として扱うつもりだったと読めるが、見出しの文はそうなっていない。実装は SPEC-46 に従っている。
- 種類(書き手の申告): 文書どうしの矛盾

### B-087 [部品 Z] ASCII の制御文字を含む id でも、以後の再接続がずっと失敗する((別の指摘) とは別の経路)
- 部品: Z
- 場所: target/src/client.ts 200-204 行、213-222 行、127-129 行。SPEC.md 4 章、5 章(id は NUL を含まなければ採用する)
- 内容: SPEC.md 5 章では、id は NUL を含まなければ採用する。そのため `id: a\x01b` のような、ASCII の制御文字(\x01〜\x08、\x0b、\x0c、\x0e〜\x1f、\x7f)を含む id も最後のイベント ID になる。この値は `Headers` には入るが、Node の fetch(undici)が送る直前に `invalid last-event-id header` として拒否する。(別の指摘) と同じく、`network` としてずっと再接続を試み、リクエストはサーバーに届かない。 (別の指摘)(U+0100 以上の文字が `Headers` で拒否される)とは拒否する場所が違うので、別の指摘にした。(別の指摘) を「非 ASCII を UTF-8 にして送る」ように直しても、この問題は残る。 `options.headers` の `Last-Event-ID` に同じ文字を入れた場合も、作成時の TypeError にならず、最初の接続からずっと失敗する((別の指摘) の 1 と比べると、Latin-1 を超える文字は同期的に拒否され、制御文字は拒否されない)。 \x85(NEL)と、中ほどのタブは送られる。 SPEC.md は、ヘッダーとして送れない id をどう扱うか(送らない、符号化する、エラーにする)を決めていない。
- 種類(書き手の申告): バグ

### B-088 [部品 Z] 接続と応答ヘッダーの待ちの出口が仕様になく、Node の隠れた既定(10 秒、300 秒)に頼っている
- 部品: Z
- 場所: target/src/client.ts:211-218。SPEC.md §3、§9
- 内容: 応答ヘッダーを返さないサーバーには 300 秒(undici の headersTimeout)、TLS や接続の途中で止まる相手には約 10 秒(undici の connect timeout)で network になり再接続する。出口はあるが、仕様にも実装にも書かれておらず、Node の版で変わりうる。仕様は応答待ちの出口を決めていない。台帳 (別の指摘)、(別の指摘)。
- 種類(書き手の申告): 文書が決めていない

### B-089 [部品 Z] async のリスナーが reject したときの扱いを、SPEC.md が決めていない(既定ではプロセスが終了する)
- 部品: Z
- 場所: target/src/client.ts 189-198 行(`#emit` はリスナーの戻り値を見ない)。SPEC.md 7 章
- 内容: SPEC.md 7 章は、リスナーが例外を「投げた」場合だけを決めている(マイクロタスクで投げ直す)。`on('message', async (ev) => { ... })` のように async 関数を登録して中で例外が起きると、戻り値の Promise が reject される。実装はこれを見ないので、Node の未処理の reject として扱われ、Node 22 の既定ではプロセスが終了コード 1 で終わる。型の上では `(ev) => void` に async 関数を渡せるので、利用者は気づきにくい。結果として 7 章の「黙って捨てない」とは合っており、ほかのリスナーとストリームの処理も続く。しかし、async リスナーをどう扱うか(EventEmitter の captureRejections のように error に回すか、などの考え)が書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-090 [部品 Z] 407 応答は、表の「そのほかの 4xx → 閉じる」ではなく、`network` としてずっと再接続する
- 部品: Z
- 場所: target/src/client.ts 212-222 行。SPEC.md 3 章の表「上記以外のステータス(204、3xx の最終応答、4xx、そのほかの 5xx など)→ error(http_status、willReconnect: false)を出して閉じる」
- 内容: Node 22 の fetch(undici)は、407(Proxy Authentication Required)の応答を受け取ると、Response を返さずに `TypeError: fetch failed` を投げる。そのため実装は、407 を `http_status`/`willReconnect: false` にできない。`network`/`willReconnect: true`(`status` なし)として、`retryMs` の間隔でずっと再接続する。SPEC.md の表では 4xx はすべて致命的で、407 だけが表と違う動きになる。`status` も付かないので、利用者は原因が 407 だと分からない。(別の指摘) と同じ種類の問題(何度やっても成功しない失敗をずっと再試行する)である。
- 種類(書き手の申告): 文書と実装の違い

### B-091 [部品 X] fetch が同期的に投げると、最初の 'error' が生成中に配信されて失われる
- 部品: X
- 場所: src/index.ts 372〜376 行、457〜479 行。仕様は SPEC-14、(別の指摘)。
- 内容: #runConnection は async 関数で、最初の await までは createEventStream の中で同期に動きます。差し替えた fetch や、fetch がない環境で fetch が同期に例外を投げると、try で捕まえたあと #reestablish から 'error' を同期に配信してしまいます。そのため、戻った直後に登録したリスナーは 1 回目の 'error' を受け取れません。SPEC-14 の「生成中は同期的に配信しない」に反します(追加 (別の指摘))。
- 種類(書き手の申告): 文書と実装の違い

### B-092 [部品 Z] 待ち時間が 2^31-1 ms を超えると、Node が 1ms に丸めて再接続が連打になる
- 部品: Z
- 場所: target/src/client.ts:314-318(setTimeout に #retryMs をそのまま渡す)、client.ts:344-347(retryMs の上限を見ない)、parser.ts:153-157(retry: は安全な整数なら採用、超えると黙って無視)。SPEC.md §1.1 retryMs、§4「それ以降の待ち時間はその値になる」、§5 retry
- 内容: `retryMs: 2147483648` や、サーバーの `retry: 3000000000` を受け付けるが、Node の setTimeout は上限を超える値を 1ms に置き換えるため、ほぼ待たずに再接続を繰り返し、そのたびに TimeoutOverflowWarning を標準エラーに出す。サーバーが「長く待て」と言ったのに逆に連打する。また 20 桁の retry: は「ASCII 数字だけなら採用」(§5)に反して無視される。台帳 (別の指摘)(未決)、(別の指摘)(食い違い)、(別の指摘)。
- 種類(書き手の申告): バグ((別の指摘))/ 文書が決めていない((別の指摘) の上限)

### B-093 [部品 Y] SPEC が参照する文書が部品になく、npm test が失敗する
- 部品: Y
- 場所: SPEC.md 冒頭(questions.md、questions-2.md、assumptions.md、ledger.md を参照)。target/test/ledger-coverage.test.ts。SPEC-04
- 内容: 参照先の 4 つの文書が部品にない。決定の中身(Q-xx の既定案、A-xx の仮定)を部品の中で確かめられない。ledger-coverage のテストが ledger.md を読むので、`npm test` は 1 件失敗し、SPEC-04 の「テストは npm test で動く」を満たさない。実装のコメント(B-xx、表 W×E10 など)も ledger.md を前提にしている。
- 種類(書き手の申告): その他(文書の欠落)

