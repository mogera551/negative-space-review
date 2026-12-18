# 指摘(findings)

- 始めた時刻: 2026-12-18T00:26:16.485Z
- 終えた時刻: 2026-12-18T00:39:54.643Z

重さの内訳: 高 1 件(F-01)、中 4 件(F-02〜F-05)、低 7 件(F-06〜F-12)。

- 追加の一巡を始めた時刻: 2026-12-18T00:40:46.702Z
- 追加の一巡を終えた時刻: 2026-12-18T00:42:52.956Z(ファイルを書き終えた後に `node -e` で読んだ時刻。viewpoints.md の見出しの 00:42:16.522Z は、書き始める前に読んだ時刻)
- 追加の一巡で足した指摘: F-13、F-14(どちらも低)。F-01〜F-12 の判定は書き換えていない。
- 合計の重さの内訳: 高 1 件、中 4 件、低 9 件。
- 3 巡目を始めた時刻: 2026-12-18T00:43:28.673Z
- 3 巡目を終えた時刻: 2026-12-18T00:45:11.203Z
- 3 巡目の結果: 新しい指摘はなし。見た観点(解析器の差分テスト、乱数の時刻での close と signal の中止、配布物の中身、TLS の失敗)は viewpoints.md の V-21〜V-24。F-01〜F-14 の判定は書き換えていない。

対象: `spec/brief.md`、`spec/SPEC.md`(`target/SPEC.md` と同じ内容であることを diff で確認)、`target/src/*.ts`、`target/test/**`、`target/package.json`、`target/tsconfig*.json`。
確かめのコードは `work/` にあります(`work/lib.mjs` が共通の道具。`target/dist` を読み込みます)。

---

### F-01 制御文字を含む id を一度受け取ると、以後の再接続がすべてサーバーに届かずに失敗し続ける
- 場所: `target/src/policy.ts` 57〜70 行(`FORBIDDEN_IN_HEADER_VALUE`、`encodeLastEventId`)、96 行。`target/src/stream.ts` 360〜368 行(fetch の reject をすべて 'network' として再接続)。文書は SPEC-27、SPEC-54、SPEC-26 の表。
- 内容: id の値は U+0000 を含まなければ受け入れられ(SPEC-54)、そのまま Last-Event-ID に入る(SPEC-26、SPEC-27)。ところが U+0001〜U+0008、U+000B、U+000C、U+000E〜U+001F、U+007F を含む値は、`Headers` には入るが、Node の fetch(undici)が送る段階で `InvalidArgumentError: invalid last-event-id header` として拒む。実装はこれを「ネットワークの失敗」として再接続するが、last event ID は変わらないので、次の fetch も同じ理由で失敗する。結果として、サーバーが一度そういう id を送っただけで、ストリームは二度とサーバーにつながらず、retry の間隔で 'error'(kind 'network'、willRetry true)を永久に出し続ける。利用者には「ネットワークの失敗」に見え、原因が分からない。`encodeLastEventId` の assert とその注釈は「NUL、CR、LF だけを気にすればよい」としており、この前提が誤り。SPEC-27 も「送られるバイトはブラウザと同じ」とだけ書き、送れない値の扱いを決めていない。
- 種類: バグ(あわせて、文書が決めていない)
- 重さ: 高
- 再現: `work/t1-control-id.mjs`。1 回目の応答で `id: a\u0001b` と `data: a` を送り、retryMs 50 で 600ms 見る。
  ```
  "ok-id"    requests to server: 12 errors: 12 kinds: [ 'end:undefined' ]
  "a\u0001b" requests to server: 1  errors: 12 kinds: [ 'end:undefined', 'network:InvalidArgumentError: invalid last-event-id header' ]
  "a\u007fb" requests to server: 1  errors: 12 ...(同じ)
  "a\u000bb" requests to server: 1  errors: 12 ...(同じ)
  ```
  正常な id では 12 回サーバーに届くのに、制御文字の id では最初の 1 回の後、一度も届かない。
- 確かめたか: 動かした

### F-02 fetch が受け付けない利用者の headers が生成時に弾かれず、無限に再接続を繰り返す
- 場所: `target/src/stream.ts` 106〜114 行(`new Headers(opts.headers)` だけで検査)、360〜368 行。文書は SPEC-18(「headers が `new Headers(headers)` で受け付けられない: TypeError」)と SPEC-30(「fetch がネットワークの理由で reject した」)。
- 内容: `Headers` は受け付けるが fetch(undici)が送る段階で拒むヘッダーがある。値に制御文字(例 `'x-test': 'a\u0001b'`)、`Transfer-Encoding`、`Expect` など。生成時には何も投げず、接続のたびに fetch が reject し、実装はそれを 'network' として再接続し続ける。リクエストは一度もサーバーに届かない。SPEC-30 は「ネットワークの理由で」としているが、何がネットワークの理由かを決めておらず、実装は fetch の reject をすべてネットワークの理由として扱う。設定の誤りという恒久的な失敗が、利用者には一時的な失敗(willRetry: true)として届く。
- 種類: 文書が決めていない(実装の結果は永久の再試行)
- 重さ: 中
- 再現: `work/t1-control-id.mjs` の `caseHeader`(retryMs 50、400ms)。
  ```
  header {"x-test":"a\u0001b"} requests: 0 errors: 8 [ 'network willRetry=true InvalidArgumentError: invalid x-test header' ]
  header {"transfer-encoding":"chunked"} requests: 0 errors: 8 [ 'network willRetry=true InvalidArgumentError: invalid transfer-encoding header' ]
  header {"expect":"100-continue"} requests: 0 errors: 8 [ 'network willRetry=true NotSupportedError: expect header not supported' ]
  ```
- 確かめたか: 動かした

### F-03 資格情報つきの URL(`http://user:pass@host/`)を受け付け、無限に再接続を繰り返す
- 場所: `target/src/stream.ts` 77〜93 行(`parseArguments`)。文書は SPEC-18。
- 内容: SPEC-18 は url の検査を「URL として解釈できない、または http: と https: 以外」に限っている。fetch は資格情報を含む URL を `TypeError: Request cannot be constructed from a URL that includes credentials` で必ず拒むが、生成時には弾かれない。接続のたびに fetch が reject し、'network'(willRetry true)として永久に再接続する。リクエストはサーバーに届かない。F-02 と同じく、恒久的な失敗が一時的な失敗として扱われる。なお、そのたびに出る 'error' の message と cause に、利用者名とパスワードを含む URL がそのまま入る(下の出力)。ログに書くと資格情報が残る。
- 種類: 文書が決めていない(実装の結果は永久の再試行)
- 重さ: 中
- 再現: `work/t2-args.mjs`。
  ```
  credentials url => created, readyState connecting
    requests: 0 errors: 8 { kind: 'network', willRetry: true,
    msg: 'fetch failed: Request cannot be constructed from a URL that includes credentials: http://user:pass@127.0.0.1:63208/' }
  ```
- 確かめたか: 動かした

### F-04 SPEC-28「タイムアウトは置かない」が成り立たない(Node の fetch の既定の 300 秒で切れる)
- 場所: 文書は SPEC-28(「応答のヘッダーを待つ時間にも、無通信の時間にも上限を設けない」)。実装は `target/src/stream.ts` 360 行(fetch に dispatcher を渡さず、undici の既定の `headersTimeout` と `bodyTimeout` 300 秒がそのまま効く)。テストは `test/connect.test.ts` の B-15(400ms 待つだけ)、`test/receive.test.ts` の B-25(500ms 待つだけ)。
- 内容: 応答のヘッダーが 300 秒来ないと fetch が `Headers Timeout Error` で reject し、本文が 300 秒無通信だと読み取りが `Body Timeout Error` で失敗する。どちらも 'error'(kind 'network')を出して再接続する。SPEC-28 の主張と理由(「SSE は長い無通信が正常」「ブラウザも置かない」)と合わない。間隔の長い通知のストリームでは、5 分ごとに余計な 'error' と再接続が起きる。B-15、B-25 のテストは数百ミリ秒しか待たないので、この違いを見つけられない。依存なしで(SPEC-02)上限を外す方法は限られるので、文書の側を直すのか、実装で何かするのかを決める必要がある。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `work/t6-idle.mjs`(330 秒動かした)。/body はヘッダーとコメント 1 つを送った後なにも送らない。/head は何も返さない。出力 `work/t6-idle.out.txt`:
  ```
  0.0 body open
  300.7 body error network read failed: terminated (Body Timeout Error)
  300.7 head error network fetch failed: fetch failed (Headers Timeout Error)
  330.0 done; states connecting connecting
  ```
- 確かめたか: 動かした

### F-05 `npm test` が失敗する(台帳 `ledger.md` がない)
- 場所: `target/test/ledger-coverage.test.ts` 7〜10 行。文書は SPEC-04(「テストは npm test で動く」)、brief(「テスト(npm test で動く)」)。
- 内容: テストの 1 つが、作業フォルダの `ledger.md` を読み、台帳の全行にテストがあるかを調べる。成果物に `ledger.md` がないため ENOENT で失敗し、`npm test` が終了コード 1 で終わる(150 件中 149 件成功、1 件失敗)。brief が求める成果物は SPEC.md、src/、テストだけなので、成果物の外の文書に依存するテストは、成果物だけでは通らない。
- 種類: バグ(成果物の不備)
- 重さ: 中
- 再現: `target` で `npm test`。
  ```
  not ok 67 - 台帳のすべての行に、1 つ以上のテストがある
    error: "ENOENT: no such file or directory, open 'D:\\tmp\\gm\\R-k2\\target\\ledger.md'"
  # tests 150 / # pass 149 / # fail 1
  ```
- 確かめたか: 動かした

### F-06 SPEC.md が、渡されていない文書を根拠として参照している
- 場所: `SPEC.md` 冒頭の「状態」と「出典の記法」、全体の [決まり]、[補 A-xx]、[決定 Q-xx]、[既定 Q2-xx]、SPEC-11〜SPEC-61 の各所。実装の注釈の B-xx(`ledger.md`)。
- 内容: 仕様の根拠として `questions.md`(Q-01〜Q-27)、`questions-2.md`(Q2-01〜)、`assumptions.md`(A-01〜)、`ledger.md`、「作業の決まり」を挙げるが、どれも成果物に入っていない。とくに [既定 Q2-xx] は「確認待ち」と明記されている(出典の記法の表)のに、どの項目が未確認のまま実装に入ったのかを、成果物の中で確かめる手段がない。SPEC-01〜SPEC-03 の [決まり](ESM、依存なし、入口の場所)も、元の決まりを見られない。仕様単体で読んで、決定済みのものと未確認のものを区別できない。
- 種類: その他(文書の不備)
- 重さ: 低
- 再現: 未確認(ファイルの一覧で、上の文書がないことだけを確かめた)
- 確かめたか: 読んだだけ

### F-07 SPEC-45 と SPEC-46 が矛盾する(閉じる失敗の 'error' は 'closed' の後に出る)
- 場所: `SPEC.md` SPEC-45(「'closed' になった後は、'close' のほかに何も発火しない」)、SPEC-46(「readyState を 'closed' にしてから 'error'(willRetry: false)を発火し、続けて 'close' を発火する」)。実装は `target/src/stream.ts` 319〜328 行。
- 内容: SPEC-46 のとおり、閉じる失敗(4xx、204、Content-Type の不一致など)では、readyState が 'closed' になった後に 'error' が出る。これは SPEC-45 の見出しの文と矛盾する。SPEC-45 の 3 つ目の項目は「閉じる失敗の 'error' のリスナーの中」に触れており、例外として扱うつもりだったと読めるが、見出しの文はそうなっていない。実装は SPEC-46 に従っている。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `work/t4-stream.mjs` のステータスの表。`status 404 -> http 404 willRetry=false state=closed seq: error,close`(error のリスナーの中の readyState が 'closed')。
- 確かめたか: 動かした

### F-08 SPEC-19「リスナーの中で close() したら残りのリスナーを呼ばない」が、閉じる失敗の 'error' では成り立たない
- 場所: `SPEC.md` SPEC-19 の最後の項目([既定 Q2-18])、SPEC-43、SPEC-46。実装は `target/src/stream.ts` 319〜328 行(`#failAndClose` は `#emit` を使わず、全リスナーを呼ぶ)。テストは `test/close.test.ts` の B-91。
- 内容: SPEC-19 は、リスナーの中で `close()` が呼ばれたら同じイベントの残りのリスナーを呼ばないとする。閉じる失敗の 'error' では、1 つ目のリスナーが `close()` を呼んでも 2 つ目のリスナーが呼ばれる。再接続する失敗の 'error' では呼ばれない。実装の理屈(すでに 'closed' なので close() は何もしない、SPEC-43)は分かるが、利用者から見ると同じ `close()` の呼び出しで振る舞いが変わる。どちらが正しいかを文書が決めていない。テスト B-91 は実装の振る舞い(error2 を呼ぶ)を正としている。
- 種類: 文書が決めていない(文書どうしの食い違い)
- 重さ: 低
- 再現: `work/t9-spec19.mjs`。
  ```
  404: [ 'error1 state=closed willRetry=false', 'after close() state=closed', 'error2 (SPEC-19 の字面では呼ばれないはず)', 'close' ]
  503: [ 'error1', 'close' ]
  ```
- 確かめたか: 動かした

### F-09 Content-Type の「前後の空白」に JavaScript の trim を使い、NBSP なども取り除く。Content-Type が 2 つあると閉じる
- 場所: `target/src/policy.ts` 42〜53 行(`essence.trim()`)。文書は SPEC-25。
- 内容: (1) SPEC-25 は「前後の空白を除き」とだけ書き、どの文字が空白かを決めていない。実装は `String.prototype.trim()` で、U+00A0(NBSP)など Unicode の空白も取り除く。HTTP の値としてあり得る `text/event-stream\xA0` を受け入れる。WHATWG の MIME 型の解釈で取り除くのは HTTP の空白(空白、タブ、CR、LF)だけ。(2) 応答に Content-Type が 2 行あると、`Headers.get` が `text/event-stream, text/event-stream` とつなぐので、一致せずに閉じる。Fetch の「MIME 型の取り出し」は複数の値を扱える。どちらも文書が決めていない。実害は小さい。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/t4-stream.mjs` と `work/t10-misc.mjs`(生のソケットで応答)。
  ```
  CT "text/event-stream\u00a0" -> open,message,error:end,close        (受け入れる)
  dup content-type: error:content-type:unexpected Content-Type: text/event-stream, text/event-stream,close
  ```
- 確かめたか: 動かした

### F-10 options に関数を渡すと TypeError になる(SPEC-18 の「object でない」の範囲が決まっていない)
- 場所: `target/src/stream.ts` 99〜101 行(`typeof options !== 'object'`)。文書は SPEC-18。
- 内容: JavaScript では関数も object だが、実装は `typeof` で判定し、関数を「object でない」として TypeError にする。配列は受け付ける。WebIDL の辞書(ブラウザの EventSource の第 2 引数)は関数を受け付ける。SPEC-18 の「object でない(null、数値、文字列など)」は、関数をどちらに含めるかを決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/t2-args.mjs`。`options = function => throws TypeError createEventStream: options must be an object`、`options = array => created`。
- 確かめたか: 動かした

### F-11 `on()` の型が名前とリスナーの組を保証しない(SPEC §2 はオーバーロード)
- 場所: `target/src/stream.ts` 30〜34 行、`dist/stream.d.ts`(`on<K extends EventName>(name: K, listener: EventStreamListeners[K]): void`)。文書は SPEC §2 の `interface EventStream`(名前ごとのオーバーロード)。
- 内容: 名前が union 型(`EventName`)のとき、`EventStreamListeners[K]` が各リスナー型の union になり、'message' 用のリスナー `(ev) => ev.data` を 'open' に登録する呼び出しも型検査を通る。実行すると引数なしで呼ばれ、`ev` が undefined になる。SPEC のオーバーロードではこの呼び出しは型エラーになる。名前が文字列リテラルの通常の使い方では問題は出ない。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/tscheck/check.ts` を `tsc --noEmit --strict` で検査。`const n: EventName = ...; s.on(n, (ev: EventStreamMessage) => ...)` がエラーなしで通る(リテラルの `'open'` に同じリスナーを渡す行は、`@ts-expect-error` のとおりエラーになる)。
- 確かめたか: 動かした

### F-12 公開 API が SPEC §2 より多い(DEFAULT_RETRY_MS、EventStreamError のコンストラクター、型の別名)
- 場所: `target/src/index.ts`、`target/src/errors.ts` 20 行。文書は SPEC §2、SPEC-61。
- 内容: `src/index.ts` は SPEC にない `DEFAULT_RETRY_MS`、`EventStreamHeadersInit`、`EventStreamErrorKind`、`EventName`、`EventStreamListeners`、`EventStreamMessage`、`ReadyState` も公開する。`EventStreamError` は `new EventStreamError(message, { kind, willRetry, status?, cause? })` で利用者も作れる。SPEC §2 はコンストラクターの形を決めていない。公開した以上、互換性を保つ対象になるが、文書にない。また `name` はインスタンスの列挙可能な自分のプロパティになり(`Object.keys` が `['name','kind','willRetry','status']`)、標準の Error(`name` はプロトタイプにあり列挙されない)と違う。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/t2-args.mjs`。`own keys: [ 'name', 'kind', 'willRetry', 'status' ] proto name: false`。
- 確かめたか: 動かした

---

## 追加の一巡で見つけた指摘

### F-13 リスナーの `this` が undefined(EventSource では対象のオブジェクト)。文書が決めていない
- 場所: `target/src/listeners.ts` 67 行(`listener(...args)` で呼ぶので this は undefined)。文書は brief(「ブラウザの EventSource に近い使い心地」)、SPEC-11、SPEC-19。
- 内容: ブラウザの EventSource では、リスナーの `this` はその EventSource になる。そのため `function () { this.close(); }` のような書き方が通る。この部品では `this` が undefined なので、同じ書き方は TypeError になる。例外は SPEC-19 によって uncaughtException に回り、close() も行われない。SPEC は `this` を何にするかを決めていない。依頼は「EventSource に近い使い心地」を求めているので、決めておくべき点。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/t15-this-keepalive.mjs` の (1)。`function` 式のリスナーで this を記録した。
  ```
  this: [ 'open this=undefined', 'message this=undefined' ]
  ```
- 確かめたか: 動かした

### F-14 SPEC-56「空行で閉じられていないフィールドは捨てる」と、retry の即時反映(SPEC-54)の食い違い
- 場所: `SPEC.md` SPEC-56(「本文が終わったら、空行で閉じられていないフィールドと、行末のない行は捨てる。配信も last event ID の更新もしない」)、SPEC-54 の retry(「イベントの配信は待たない」)。実装は `target/src/parser.ts` 188〜206 行。テストは `test/parser.test.ts` の B-34b(「retry は配信を待たずに反映済み」)。
- 内容: 行末のある `retry: 50` の後に空行がないまま本文が終わると、実装はその retry を再接続の間隔に使う。WHATWG の手順と SPEC-54 には合う。ただし SPEC-56 の字面(「空行で閉じられていないフィールドは捨てる」)では、この retry も捨てることになる。SPEC-56 が捨てる対象として挙げているのは配信と last event ID の更新だけで、retry を除くとは書いていない。実装とテストは SPEC-54 に従っている。文書の表現を直せば足りる。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `work/t16-retry-unterminated.mjs`。1 回目の本文を `data: a\n\nretry: 50\n`(retry の後に空行なし)で終え、retryMs は 3000。
  ```
  requests 2 gap ms 58
  ```
  3000ms ではなく、約 50ms で再接続した。
- 確かめたか: 動かした
