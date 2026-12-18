# 観点の記録(アップロード待ち行列 upload-queue)

確かめ用のコードはすべて D:\tmp\gm\R-k3\work\ にある(共通部品は work/lib.mjs)。

### V-1 文書の同一性と成果物の揃い方(SPEC の写し、dist と src、ビルド・テスト)
- 見た所: spec/SPEC.md と target/SPEC.md、target/package.json、tsconfig.json、tsconfig.test.json、.gitignore、target/dist/*
- 動かしたこと: `diff spec/SPEC.md target/SPEC.md`(同じ)。src を `tsc --outDir work/distcheck` でコンパイルし直して dist と比べた(違いは .map だけ)。`npm test` を 3 回(3 回とも 45 件成功、約 2.5 秒)。
- 問題がなかった所: 2 つの SPEC は同じ内容。dist は今の src から作ったもの。テストは安定して通る。実行時の依存がない(import は node:http / node:https / node:crypto と自前のみ)。package.json の exports / types が dist を指している。
- 出た指摘: なし

### V-2 依頼(brief)と SPEC の食い違い
- 見た所: spec/brief.md 全体、SPEC.md「公開 API」「送り直し」「判断したことのまとめ」
- 動かしたこと: work/e08-status.mjs(状態コードごとの送り直しの有無)
- 問題がなかった所: brief の API(createUploadQueue の 3 つのオプションと既定値 2 / 3、add / cancel / pause / resume / on 3 種 / onIdle)は名前・引数・既定値とも SPEC と実装に揃っている。brief の `PUT {endpoint}/{name}` と本文に data は守られている。`off` の追加はまとめに書かれている。
- 出た指摘: F-9、F-10

### V-3 引数の検査(createUploadQueue / add / on / off)
- 見た所: SPEC.md「createUploadQueue」「queue.add」「queue.on / queue.off」、src/queue.ts 294-340 行、267-289 行
- 動かしたこと: work/e03-validation.mjs(文字列や null の concurrency、Infinity、URL オブジェクトの endpoint、`file:`、孤立サロゲートの name、`...`、`%2e%2e`、各種 TypedArray、DataView、切り離された Uint8Array、関数でないリスナー、未知イベントの off、同じリスナーの二重登録)
- 問題がなかった所: endpoint の型違い・不正 URL・http/https 以外は TypeError。concurrency 0 / 1.5 / NaN、retries -1 / 0.5 / Infinity は RangeError。name の空文字、`.`、`..` は TypeError。Uint8Array 以外(Int8Array、Uint8ClampedArray、DataView、ArrayBuffer、配列、文字列)は TypeError。例外のときに待ち行列に何も入らない(id を作る前か、items に入れる前に投げる)。`file` の name / data は 1 回だけ読む。未知イベントは on / off とも TypeError。切り離された Uint8Array は byteLength 0 として空で送られるが、書き換え禁止の注意書きの範囲内として指摘にはしなかった。
- 出た指摘: F-4、F-5、F-6、F-7、F-12

### V-4 URL の組み立て
- 見た所: SPEC.md「送信」、src/queue.ts 343-348 行(buildUrl)
- 動かしたこと: work/e07-url.mjs(偽サーバーが受けた req.url を見る。クエリ+フラグメント付き、末尾 `/` 複数、ホストだけ、`%2F` で終わるパス、`'()*!`、`...`、`.hidden`、`%2e%2e`、バックスラッシュ、NFC / NFD の é、空クエリ `?`、`/./up/../up2`)
- 問題がなかった所: 末尾 `/` は 1 つにまとまる、クエリは残り name はパスの最後に入る、`#` 以降は捨てる、`/` は `%2F`、`%` は `%25` になり 1 区切りから外れない、`...` などはそのまま 1 区切り、endpoint 側の `.` / `..` は URL の解釈どおり。上の階層に抜ける URL は作れなかった。
- 出た指摘: なし

### V-5 送信の中身(メソッド、ヘッダー、本文、刻み)
- 見た所: SPEC.md「送信」「イベント」、src/transport.ts 全体
- 動かしたこと: work/e09-progress-delay.mjs(0、1、64Ki-1、64Ki、64Ki+1、3×64Ki、10×64Ki+7、200×64Ki+5 バイト)。work/e15-odd-data.mjs(SharedArrayBuffer 上、長さ追従の resizable ArrayBuffer 上の Uint8Array)。
- 問題がなかった所: PUT、Content-Type、Content-Length、本文の一致(テストと合わせて確認)。progress は sent 0 → 64 KiB ごと → total で、どの大きさでも期待どおりの列になり、done はその後。空データは `{0,0}` 1 回。subarray なので本文を複製していない。SharedArrayBuffer 上のデータも送れる。
- 出た指摘: F-2(本文の途中で応答が来た場合だけ外れる)

### V-6 本文の途中でサーバーが応答したときの後始末(接続・ソケット・プロセス)
- 見た所: src/transport.ts 25-35 行(finish)、61-72 行、74-90 行
- 動かしたこと: work/e01-early-2xx.mjs、e02-early-error-leak.mjs(Node 既定のサーバー相手、413)、e02b-early-error-leak-noka.mjs(サーバーから切らない、503)、e02c-leak-pileup.mjs(concurrency 1 で 5 本、413 と 200)、e10-server.mjs / e10-client.mjs(別プロセスでプロセスの寿命を測る)
- 問題がなかった所: 本文を読み終えてから応答するふつうのサーバーでは、接続は keep-alive で再利用され、残らない(V-8)。
- 出た指摘: F-1、F-2

### V-7 状態コードと送り直しの判定・間隔
- 見た所: SPEC.md「送り直し」「エラーの型」、src/errors.ts、src/queue.ts 73-75 行、196-216 行
- 動かしたこと: work/e08-status.mjs(200/201/204/299/301/302/304/307/400/404/408/409/413/425/429/499/500/501/503/599/600、2xx の応答本文の途中で切断、応答本文がゆっくり来る 2xx)。work/e09-progress-delay.mjs で既定の間隔を実測。
- 問題がなかった所: 2xx は done(204 も)。3xx は追わず送り直さない。408/425/429/5xx は送り直し、送信は retries+1 回。それ以外の 4xx と 600 は 1 回で failed。`status` が入った UploadHttpError。応答本文の途中で切れたら ECONNRESET の Node エラーで送り直す。応答本文を読み終えてから done。間隔は実測 102 / 201 / 400 ms。最後のエラーが failed に載る。
- 出た指摘: F-11

### V-8 無通信タイムアウトと接続の再利用
- 見た所: SPEC.md「送信」、src/transport.ts 55-59 行、src/queue.ts 70 行
- 動かしたこと: work/e06-timeout-keepalive.mjs(timeoutMs 200 で 30 本を順に送る、400 ms 空けてもう 1 本、本文を読まないサーバーに 32 MiB)。work/e14-after-full-body.mjs(本文受信後に応答が遅れる)。work/e17-connect-timeout.mjs(接続中のまま 2 秒置く)。
- 問題がなかった所: 30 本が 1 本の接続を使い回し、誤ったタイムアウトも警告(MaxListenersExceeded など)も出ない。間を空けた後の送信も成功。本文を読まないサーバーでは送信が止まり、約 300 ms で UploadTimeoutError、送り直しの後 failed。応答が来ないときもタイムアウトする(テスト)。既定値は 30 000 ms。
- 出た指摘: F-8、F-13

### V-9 同時送信数と順番(FIFO、再送待ちの扱い)
- 見た所: SPEC.md「順番と同時送信数」、src/queue.ts 151-157 行、203-209 行
- 動かしたこと: work/e05-retry-order.mjs、work/e05b-retry-order-lifo.mjs、work/e11-fuzz.mjs(サーバー側の同時処理数の最大を測る)
- 問題がなかった所: 追加順に始まる。再送待ちの間は枠を使わず、ほかのファイルが先に進む(concurrency 1 で `a,b,c,d,a,b`)。乱数の操作を混ぜてもサーバー側の同時処理数は concurrency(3)を超えなかった(本文の途中で応答する場合を除く。F-1)。
- 出た指摘: F-3

### V-10 pause / resume
- 見た所: SPEC.md「queue.pause() / queue.resume()」、src/queue.ts 257-265 行
- 動かしたこと: work/e05b-retry-order-lifo.mjs(pause 中に再送待ちが明ける)、work/e11-fuzz.mjs と e16b-reentrancy.mjs(pause 中に sent:0 の progress が出ないかを数える)
- 問題がなかった所: add 直後に同期で pause すれば何も始まらない。pause 中は再送も始まらず、待ちが明けたものは待ち行列に戻って resume を待つ。送信中のものは最後まで送る。何度呼んでもよい。pause 中も add / cancel できる。乱数の検査で pause 中に始まった送信は 0 件。
- 出た指摘: なし

### V-11 cancel と「done か failed がちょうど 1 回」の約束
- 見た所: SPEC.md「queue.cancel(id)」、src/queue.ts 159-218 行、231-255 行、src/transport.ts 45-50 行
- 動かしたこと: work/e11-fuzz.mjs(3 つの種で各 30 回、乱数で 503 / 404 / 接続切断 / 取り消し / pause / resume を混ぜる)、work/e14-after-full-body.mjs(応答待ちの間の取り消し)
- 問題がなかった所: 待ち・送信中・再送待ちのどれを取り消しても、その場で AbortError 付きの failed が 1 回出て、true が返る。終わった id・知らない id は false でイベントなし。取り消した送信の progress / done は後から出ない(isCurrent と settled で止めている)。乱数の検査で、どの id もちょうど 1 回の終わりのイベント、onIdle は毎回解決(problems 0)。
- 出た指摘: F-8

### V-12 イベントとリスナー(例外、リスナーからの呼び出し)
- 見た所: SPEC.md「queue.on / queue.off」、src/queue.ts 117-132 行、267-289 行
- 動かしたこと: work/e04-listener-throw.mjs(progress と done のリスナーが例外を投げる)、work/e16-reentrancy.mjs → e16b-reentrancy.mjs(リスナーの中から add / cancel / pause / resume を乱数で呼ぶ。3 つの種で各 40 回)。e16 は確かめ側の作りが悪く(リスナーが最後に pause すると仕様どおり onIdle が解決しない)、onIdle が止まったように見えたので、終盤はリスナーが pause しないように直した e16b で確かめ直した。さらに e16c-reentrancy-diagnose.mjs で、止まった回はどれも「リスナーが最後に pause した状態」(listenerPaused= true)で、resume すると多くは解決すること(解決しない回は、resume 後に出たイベントでリスナーがまた pause したため)を確かめ、実装の不具合ではないと判断した。
- 問題がなかった所: リスナーの例外は uncaughtException として投げ直され、待ち行列は 3 ファイルとも done まで進む。on は queue を返し、off で外れる。リスナーから add / cancel / pause / resume を呼んでも、終わりのイベントはちょうど 1 回、add が id を返す前のイベントなし、pause 中の開始なし、onIdle は解決(problems 0)。
- 出た指摘: F-6、F-7

### V-13 onIdle
- 見た所: SPEC.md「queue.onIdle()」、src/queue.ts 134-139 行、277-280 行
- 動かしたこと: work/e11-fuzz.mjs、e16b-reentrancy.mjs(毎回 onIdle を待つ)、e02c / e10(onIdle 後のプロセスの寿命)
- 問題がなかった所: 空ならすぐ解決、pause 中に待ちがあれば解決しない、reject しない、done / failed のリスナーで追加したものも待つ、解決後も使える、複数の onIdle がそろって解決する。items が空になる 3 つの道(done、failed、cancel)すべてで checkIdle を呼んでいる。ただし onIdle が解決しても、放置された接続のためにプロセスが終わらないことがある(F-1)。
- 出た指摘: なし(F-1 に含めた)

### V-14 型宣言(利用者から見た TypeScript)
- 見た所: target/dist/*.d.ts、src/index.ts、src/queue.ts 5-57 行
- 動かしたこと: work/e12-types/consumer.ts を target の tsc で型検査(brief のとおりの書き方、Buffer の data、`instanceof UploadHttpError`、`concurrency: undefined`)
- 問題がなかった所: brief の書き方はそのまま型が通る(on のイベントごとの引数の型も推論される)。エラーのクラスは index から公開され、内部用の createUploadQueueWith は公開されていない。
- 出た指摘: F-12

### V-15 規模(多数のファイル)
- 見た所: src/queue.ts 226 行、236-239 行(pending の配列と indexOf / splice)
- 動かしたこと: work/e13-scale.mjs(pause 中に 1 万 / 4 万件を add し、後ろから cancel)
- 問題がなかった所: 1 万件で add 29 ms、cancel 45 ms。4 万件で add 82 ms、cancel 426 ms。cancel は件数の 2 乗で増えるが、ふつうの使い方の規模では問題にならないので指摘にはしなかった。
- 出た指摘: なし

### V-16 テストの網羅
- 見た所: target/test/queue.test.ts、target/test/helpers.ts
- 動かしたこと: `npm test` 3 回
- 問題がなかった所: 実際の HTTP サーバーを相手にしており、基本の送信、同時送信数、再送(5xx / 408 / 429 / 4xx / 切断 / 接続拒否 / タイムアウト)、pause、cancel(待ち・送信中・本文途中・再送待ち・リスナー内)、onIdle、引数の検査を確かめている。時間に頼るテスト(sleep / waitFor)はあるが、3 回とも安定して通った。
- 出た指摘: F-14

### V-18 大きな同時送信数と、keep-alive の古い接続の使い回し
- 見た所: src/queue.ts 151-157 行、src/transport.ts 37-43 行(既定の agent を使う)
- 動かしたこと: work/e18-many-and-stale.mjs((1) concurrency 50 で 300 ファイル、本文の中身と長さをサーバーで照合。(2) サーバーの keepAliveTimeout を 30 ms にして、25〜34 ms 空けて 40 本を順に送る)
- 問題がなかった所: (1) 300 本すべて done、サーバー側の同時処理数の最大は 50 ちょうど、本文の誤り 0。(2) 40 本すべて done、失敗 0(切れかけの接続による失敗は出なかった。出ても通信エラーとして送り直される作り)。
- 出た指摘: なし

### V-17 https の経路
- 見た所: src/transport.ts 37 行
- 動かしたこと: なし(証明書を作る手段が使えるコマンドの範囲にないため)
- 問題がなかった所: `https:` なら node:https、そうでなければ node:http を選ぶだけで、ほかの処理は共通。読んだ限りでは問題なし。なお、独自の CA や agent を渡す口はない(SPEC にもない)ので、自己署名の送信先には送れないが、依頼の範囲外として指摘にはしなかった。
- 出た指摘: なし

---

## 追加の一巡(2026-12-18T00:45:34.230Z から)

前に書いた V-1〜V-18 は書き換えていない。この巡で見た観点を V-19 から足す。

**前の判断を変えた所(1 件)**: V-17 では「独自の CA や agent を渡す口がない」ことを、依頼の範囲外として指摘にしなかった。この巡で、ヘッダー(`Authorization` など)も渡せず、認証の手段は URL のクエリか `user:pass@` しかないことを確かめた(V-20)。また、それが SPEC の「判断したことのまとめ」にも載っていないことを確かめた。実際の送信先で困りやすく、依頼者が確かめるべき判断なので、文書の問題として F-15(低)を立てた。V-17 の本文はそのまま残している。

### V-27 放置された要求とメモリ(V-6 の続き)
- 見た所: src/transport.ts 74-90 行(subarray を request.write に渡す)
- 動かしたこと: work/e25-leak-memory.mjs(`node --expose-gc`。64 MiB × 4 本を、本文を読み切るサーバーと、途中で 413 を返して接続を切らないサーバーに送り、GC 後の arrayBuffers を比べる)
- 問題がなかった所: ふつうに読み切るサーバー相手なら、送り終えて参照を捨てるとデータは解放される(0 MiB)。本文を複製していないこと(V-5)とも合う。
- 出た指摘: F-1 への補足(放置ありでは 256 MiB が残る。findings.md の「F-1 への補足」)

### V-19 エラーの型の見え方(name、stack、JSON、inspect)
- 見た所: SPEC.md「エラーの型」、src/errors.ts
- 動かしたこと: work/e19-error-shape.mjs(3 つのエラーの name、String、stack の 1 行目、Object.keys、JSON.stringify、util.inspect、DOMException の AbortError との比べ)
- 問題がなかった所: name を class field で持つ(自分のプロパティ)が、stack の 1 行目も String も `UploadHttpError: ...` / `AbortError: ...` と正しく出る。instanceof Error は true。UploadHttpError の status は JSON にも出る。UploadCancelledError は DOMException ではない(code もない)が、SPEC は name === 'AbortError' しか約束しておらず、それは守っている。
- 出た指摘: なし

### V-20 endpoint の種類と、イベントの中身の共有
- 見た所: SPEC.md「createUploadQueue」「送信」、src/transport.ts 37-43 行、src/queue.ts 121-132 行
- 動かしたこと: work/e20-endpoint-kinds.mjs(IPv4 だけで待つサーバーに `localhost`、`[::1]` の IPv6 リテラル、`user:p%40ss@` 付き。2 つのリスナーの 1 つ目がイベントの中身を書き換える)
- 問題がなかった所: localhost(IPv4 / IPv6 の選び直し)、IPv6 リテラルとも done、Host ヘッダーも正しい。user:pass は Basic 認証のヘッダーになり、`%40` も正しく戻る。イベントの中身は全リスナーで同じオブジェクトで、1 つ目が書き換えると 2 つ目に見える(出力 `[ 'mutated:-1', 'mutated:-1' ]`)。Node の EventEmitter と同じ慣習で、待ち行列の中の状態には影響しない(中の状態は item に持っている)ので指摘にはしなかった。
- 出た指摘: F-15

### V-21 https の経路と TLS の失敗の扱い
- 見た所: src/transport.ts 37 行、src/errors.ts 37-44 行
- 動かしたこと: work/e21-https-path.mjs(平文の http サーバーに `https://` で送る)
- 問題がなかった所: `https:` で node:https が使われる(TLS の握手が始まり、EPROTO で失敗する)。失敗は Node のエラーそのまま(code EPROTO)で failed に載り、onIdle は解決する。前の巡の V-17(読んだだけ)を、ここで動かして一部確かめた。正しい証明書の相手への送信は、証明書を作れないので確かめていない。
- 出た指摘: F-16

### V-22 読み込み方(ESM / CommonJS)
- 見た所: target/package.json(type: module、exports)、dist/index.js
- 動かしたこと: work/e22-require.cjs(CommonJS から require)
- 問題がなかった所: Node 22.23 では require(esm) で読み込め、公開されるのは createUploadQueue と 3 つのエラーのクラスだけ。トップレベルの await がないので require できる。
- 出た指摘: なし

### V-23 送信の速さ(64 KiB ずつ drain を待つ書き方の影響)
- 見た所: src/transport.ts 74-91 行
- 動かしたこと: work/e23-throughput.mjs(256 MiB をローカルで送る。部品と、http.request で一度に write したものを 2 回ずつ比べる)
- 問題がなかった所: 部品 269 ms / 216 ms、一度に write 210 ms / 210 ms。progress は 4097 回。ふつうの書き方とほぼ変わらない。
- 出た指摘: なし

### V-24 1xx の途中応答
- 見た所: src/transport.ts 61-72 行(`response` だけを見ている)
- 動かしたこと: work/e24-informational.mjs(頼んでいない 100 Continue と 103 Early Hints を先に送り、そのあと 200 / 503。本文 200 000 バイト)
- 問題がなかった所: 1xx を最終応答と取り違えず、200 なら done(送信 1 回)、503 なら送り直して failed 503(送信 2 回)。
- 出た指摘: なし

### V-25 テストの安定性(読み直し)
- 見た所: target/test/queue.test.ts(時間と sleep / waitFor に頼る箇所、ポートの使い方)、target/test/helpers.ts
- 動かしたこと: なし(前の巡で `npm test` を 3 回)
- 問題がなかった所: ほかの時間に頼るテスト(同時送信数を測るときの sleep(100)、取り消しの sleep(50) など)は、「起きないこと」を確かめる向きか、余裕のある待ちなので、遅い環境でも落ちにくい。サーバーは毎回 0 番ポートで立て、afterEach で閉じている。
- 出た指摘: F-17

### V-26 SPEC と brief の読み直し(一行ずつ)
- 見た所: spec/SPEC.md 全体、spec/brief.md 全体
- 動かしたこと: なし
- 問題がなかった所: 前の巡で指摘した所(F-2、F-3、F-4〜F-11、F-13)と、この巡の F-15、F-16 のほかに、文書どうしの食い違いや、実装と違う記述は見つからなかった。「使い方」の例にある `bytes` は定義されていないが、例として読めば分かるので指摘にはしなかった。進み具合の「最後は `sent === total`」は、送信が失敗した回(途中でタイムアウトなど)には当てはまらないが、成功した送信についての記述と読めるので、F-2 とは別の指摘にはしなかった。
- 出た指摘: なし

---

## 3 巡目(2026-12-18T00:49:40.406Z から)

前に書いた V-1〜V-27 は書き換えていない。この巡で見た観点を V-28 から足す。

### V-28 応答の途中で止まったときの無通信タイムアウト
- 見た所: src/transport.ts 55-72 行
- 動かしたこと: work/e26-stalled-response.mjs((a) 2xx のヘッダーだけ送って止まる、(b) 2xx の応答本文を 3 バイト送って止まる、(c) 503 のヘッダーだけ送って止まる。timeoutMs 300、retries 1)。work/e26b-stalled-error-body.mjs((c) のあと接続が片付くか)
- 問題がなかった所: (a)(b) は約 300 ms ごとに UploadTimeoutError になり、送り直してから failed(送信 2 回、約 610 ms)。応答の途中で止まっても、送信が止まったままにはならない。(c) はヘッダーを受けた時点で failed 503(送り直して 2 回)。応答本文が来ないまま残る接続も、タイムアウトで閉じられ、1 秒後には 0 本。本文を送り終えてから来た応答なら、F-1 のようには残らない。
- 出た指摘: なし

### V-29 本文の途中で応答するサーバーを混ぜた「ちょうど 1 回」の検査
- 見た所: src/queue.ts 159-218 行、src/transport.ts 25-35 行
- 動かしたこと: work/e27-fuzz-early.mjs(本文の途中で 200 / 413 / 503 を返す、読み切って 500 / 200 を返す、を乱数で混ぜ、取り消しも混ぜる。2 つの種 × 15 回 × 12 ファイル、最大 4 MiB)
- 問題がなかった所: どの id も done / failed がちょうど 1 回、決着の後の progress / done / failed はなし、onIdle は毎回解決(problems 0)。
- 出た指摘: F-1 への補足 2(放置された接続が 101 本 / 92 本)

### V-30 接続の確立中の取り消し
- 見た所: src/queue.ts 241-245 行、src/transport.ts 45-50 行
- 動かしたこと: work/e28-cancel-while-connecting.mjs(確かめの中だけ agent の createConnection を差し替え、接続中のまま 500 ms 置く。concurrency 1 で a, b を追加し、a を接続中に取り消す)
- 問題がなかった所: cancel(a) は true、a のソケットはその場で destroyed、a のイベントは progress(sent 0)と failed(AbortError)だけ、サーバーには a は届かず、空いた枠で b が送られて done。
- 出た指摘: なし

### V-31 名前解決の間の無通信タイムアウト(V-8 の続き)
- 見た所: src/transport.ts 55-59 行
- 動かしたこと: work/e29-lookup-timeout.mjs(確かめの中だけ dns.lookup を差し替え、2 秒かかる名前解決を作る。timeoutMs 300)
- 問題がなかった所: 名前解決が終われば、そのまま送って done になる(壊れはしない)。
- 出た指摘: F-13 への補足(名前解決の間もタイムアウトが効かない)

### V-32 配る形(dist に入るもの)
- 見た所: target/package.json(files: ["dist"])、target/dist/queue.js.map
- 動かしたこと: dist/queue.js.map を node で読んで sources を見た(sources は `["../src/queue.ts"]`、sourcesContent はない)
- 問題がなかった所: dist に .js と .d.ts と .map が揃い、exports は "." だけで、内部用の createUploadQueueWith には外から届かない。.map は配らない src を指しているので、配った先ではデバッガーで元のソースが見えないが、package は private: true で配る予定がないので指摘にはしなかった。
- 出た指摘: なし
