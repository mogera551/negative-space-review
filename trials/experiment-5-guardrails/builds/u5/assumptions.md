# assumptions.md — 置いた仮定の一覧(第 2 版)

依頼に書かれておらず、SPEC.md や分岐台帳で置いた仮定です。どれも人間の確認を待っています(第 2 回の回答は questions.md の Q-xx についてのもので、ここの A-xx は含みません)。退けられたら、「影響」の列にある SPEC と台帳の行を見直します。

## 1. 仕様の解釈についての仮定

| ID | 仮定 | 理由 | 退けられたときの影響 |
|---|---|---|---|
| A-01 | text/event-stream の解析と、event、data、id、retry の解釈は、WHATWG HTML Living Standard「Server-sent events」の event stream の定義に従う | 依頼の「text/event-stream」はこの規格で定義された形式。依頼は「EventSource に近い使い心地」も求めている | SPEC-50〜SPEC-57 と、台帳の B-26〜B-49 の根拠がなくなる。形式を別に決め直す必要がある |
| A-02 | 依頼の「接続が切れたら」には、本文の読み取りのエラーと、サーバーによる本文の正常な終了の両方を含む | SSE のストリームは終わらないのが前提で、サーバーが閉じるのは切断と同じ。EventSource も両方で再接続する | B-23a、B-24、表の E07、E08 の分類が変わる |
| A-03 | `retryMs` は再接続間隔の初期値(ミリ秒)。サーバーの retry を受け取ったら、以降はそちらを使い、後の再接続にも持ち越す | 名前が「retry」と「ms」から成ること。依頼の「サーバーが retry を送ってきたら、その間隔に従って」。持ち越しは WHATWG の reconnection time の定義 | SPEC-31、SPEC-32、B-63 |
| A-04 | 'open' と readyState 'open' は、応答を受け入れた時点(ステータスと Content-Type の検査を通った時点)とする | EventSource と同じ。最初のイベントを待つと、無通信のストリームでいつまでも 'open' にならない | SPEC-22、B-21、表の E01 |
| A-05 | 同時に存在する接続は 1 本まで。再接続は前の接続が切れた後に始める | 依頼の「切れたら再接続」は、切断の後の接続を言っている | SPEC-23、B-82〜B-84 の到達不能の判定 |
| A-06 | 最初の接続は createEventStream の呼び出しで始める(connect() のような別の手段は作らない) | 依頼の API に、接続を始める手段がほかにない | SPEC-17、B-13、B-69 |
| A-07 | 'open'、'message'、'close' にリスナーがないときは、何も呼ばずに捨てる | SPEC-11「登録したリスナーを呼ぶ」から。'error' だけは慣習が分かれるので Q-20 にした | B-54a |
| A-08 | 依頼の「最後に受け取った id」は、WHATWG の last event ID(空行で確定した id)とする。空行の前に切断したブロックの id は含めない。新しい接続の始めに、last event ID バッファを last event ID の値に戻す | WHATWG の定義。確定していないブロックの id を送ると、受け取っていないイベントの後から再開してしまう | SPEC-33、SPEC-55、SPEC-57、B-34b |
| A-09 | last event ID と再接続間隔は close まで持ち越し、close の後は使わない | 'closed' は終わりの状態(SPEC-42)なので、持ち越す先がない | SPEC-57 |
| A-10 | 再接続でも、url、メソッド、利用者の headers は最初の接続と同じものを使う(Last-Event-ID だけが変わる) | 依頼が再接続で変えると言っているのは Last-Event-ID だけ。細部は Q-23、Q-24 | B-70、B-71 |
| A-13 | HTTP のメソッドは GET で、リクエストの本文はない | fetch の既定。EventSource も GET。依頼の options にメソッドと本文がない | SPEC-20 |
| A-15 | on() に渡せる名前は TypeScript の型で 4 つに限る | 依頼の API が 4 つの名前だけを挙げている。実行時の扱いは Q-21 | B-58 |
| A-16 | 複数の createEventStream のインスタンスは、状態を共有しない | 依頼に共有の話がない | 台帳 3.6 |

## 2. 実装の進め方についての仮定(外から見える挙動は変えない)

| ID | 仮定 | 理由 |
|---|---|---|
| A-11 | fetch は Node 22 のグローバル fetch を呼び出しのたびに読む。差し替えの口は公開しない。テストは主にローカルの HTTP サーバーを立てて試す。本物の fetch では作れない競合(B-20、B-84)、後始末の失敗(B-19)、到達不能の検査(B-18、B-26)だけは、テストの中で `globalThis.fetch` を一時的に差し替える | 公開 API を依頼どおりにする決まり。実行時の依存を使わない決まり |
| A-12 | 閉じるときと切断のときは、signal に付けた abort のリスナーを外す、受け入れない応答の本文を捨てる、タイマーを止める、終わった接続の AbortController を abort する、といった後始末をする | 資源の漏れを防ぐため。後始末の失敗の扱いは Q-27 |
| A-17 | テストは開発時の依存の TypeScript(`tsc`)でコンパイルし、Node の組み込みの `node:test` で動かす(`npm test`)。uncaughtException や未処理の reject を確かめるテストは子プロセスで動かす(`test/fixtures/`) | 決まりで開発時の依存は認められている。テストの道具を増やさずに済む |

## 3. 実測した事実(Node v22.23.4、このフォルダで確認)

仕様の根拠ではありませんが、台帳と質問の前提にしています。

| ID | 事実 | 使った場所 |
|---|---|---|
| A-14a | `new Headers({ 'Last-Event-ID': '日本' })` は TypeError を投げる(値は ByteString で、U+00FF までしか使えない) | B-67、Q-22 |
| A-14b | Headers は値の前後の空白を取り除く(`' a '` は `'a'` になる)。空文字の値は受け付ける | B-66b、B-68、Q-22 |
| A-14c | `setTimeout` に 2147483647 を超える値を渡すと、TimeoutOverflowWarning を出して 1ms で発火する | B-08d、B-45、Q-12、Q-13 |
| A-14d | 生のソケットから `HTTP/1.1 600 Weird` を返すと、fetch はステータス 600 の応答をそのまま返す | B-85、Q2-01 |
| A-14e | UTF-8 のバイト列を 1 バイト 1 文字の文字列にして Last-Event-ID に入れると、そのバイトがそのまま送られる(サーバーで UTF-8 として読み直せる) | B-67、B-87、SPEC-27 |
| A-14f | 本文を読んでいる途中で AbortController を abort すると、待っている `reader.read()` は AbortError で reject し、続く `reader.cancel()` も reject する | B-23b、B-81 |
| A-14g | Location のない 302 には、fetch は追わずに 302 の応答を返す。Location が自分を指す 302 が続くと、`TypeError: fetch failed`(cause: redirect count exceeded)で reject する | B-16c、B-14b |

A-14 は仮定ではなく、確認した事実(実装上の制約)です。ほかの仮定と同じ番号の並びに置いたので、ID を A-14a〜g としました。
