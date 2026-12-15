# 照合の結果: Remix 3.4.0(要求の扱い、フォーム、node-fetch-server、multipart / form-data)

- 始め: 2026-12-15T14:45:52Z(`date -u` で記録)
- 終わり: 2026-12-15T15:06:03Z
- 番号の対応: findings の F-n は台帳の項目 I-n と同じ問題です(台帳の行 ID の F-01 などとは別です)。
- 確かめに使ったコードは probes/ にあります。出力は probes/pNN.out です。動かした環境は Node 24.24.0、npm の remix@3.4.0、Linux です。

## 脆弱性らしきもの(先に書きます)

1. F-1(高): node-fetch-server は Fetch の応答の Content-Length が本文と合わなくても、本文をすべて書きます。HTTP/1.1 の keep-alive 接続では応答の境界がずれ、1 本目の応答の余ったバイトが 2 本目の要求への応答として読まれました。アプリが Content-Length を文字数で数えるといったよくある誤りがあると、送り手が入れた文字列が、同じ接続の別の要求への応答になり得ます。
2. F-27(高): createRequestListener は、処理関数が同期で undefined か null を返すと、捕まえられない例外でプロセスが終了します。return を忘れた分岐に要求が 1 つ届くだけで落ちます。router.fetch は async なので、ルーター経由ならこの形にはなりません。
3. F-2(高): 上限の設定(maxFileSize、maxFiles、maxParts、maxTotalSize、maxHeaderSize)に NaN や数値にならない文字列を渡すと、その上限が黙って外れます。Number(process.env.X) が未設定で NaN になる形で、30 MiB のファイルがメモリーに読まれました。

どれも条件(アプリ側の誤りや設定の誤り)が要ります。公開の場には書かず、扱いを相談してください。

---

### F-1 Content-Length が本文と合わない応答で、keep-alive 接続の応答の境界がずれる
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の writeResponseHead と writeResponseBody(874〜1000 行付近)
- 内容: Fetch の応答の Content-Length をそのまま Node に渡し、本文は長さに関係なくすべて書きます(Node の strictContentLength は既定で false)。本文が長いと余ったバイトが次の応答の始まりとして読まれ、短いと次の応答が本文に吸われます。範囲の文書は Content-Length について何も言いません。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: probes/p13-content-length.mjs(1 本の接続に 2 つの要求をパイプラインで送ります。Content-Length を文字数で数える版では 2 本目の応答として「INJECTED!」が読まれ、正しいバイト数の版では本物の応答が読まれます)。probes/p12-framing.mjs(長い場合と短い場合)
- 確かめたか: 動かした

### F-2 上限の設定に NaN や数値でない値を渡すと、上限が黙って外れる
- 場所: packages/multipart-parser/src/lib/multipart.ts の #append と MultipartHeaderReader(243 行で NaN を Infinity にしている)、packages/form-data-parser/src/lib/form-data.ts の parseFormData(既定値の分割代入)
- 内容: 比べる式が `x > NaN` になり常に false です。maxFileSize、maxTotalSize、maxFiles、maxParts が NaN や 'abc' のとき上限がなくなり、stable 版ではファイルをすべてメモリーに読みます。maxHeaderSize の NaN は実装がわざわざ Infinity にしています。'10' は数値として効き、0 や負は全部を拒みます。名前の書き間違い(maxFilesize)は既定に戻るので広い側には倒れません。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: probes/p01-form-data-parser.mjs(S-08 の行)、probes/p22-urlencoded-limits.mjs(urlencoded でも maxTotalSize と maxParts の NaN で上限が外れる)、probes/p10-middleware.mjs(formData({ maxFileSize: Number(undefined) }) で 30 MiB が通り、10 MiB の数値では MaxFileSizeExceededError)、probes/p02-multipart.mjs(maxHeaderSize=NaN で 100 KB のヘッダーが通る)
- 確かめたか: 動かした

### F-3 multipart-parser README の Size Limits の例が動かない
- 場所: multipart-parser.README.md の「Size Limits」の例
- 内容: 例は `remix/multipart-parser/node` から parseMultipartRequest を import し、Fetch の Request を渡します。node 版は req.headers['content-type'] を読むので、Request では常に「Request is not a multipart request」になり、例のコードではすべての要求が 400 になります。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: probes/p02-multipart.mjs の「F-85 README example」の行
- 確かめたか: 動かした

### F-4 form-data-parser README の「Smart fallback」と Usage が矛盾する
- 場所: form-data-parser.README.md の Features(Smart fallback)と Usage
- 内容: Features は「ほかのフォーム要求には native の request.formData() を使う」と書き、Usage は「ほかのメディア型は本文を読む前に FormDataParseError」と書きます。実装は後者で、native へのフォールバックはありません。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: probes/p01-form-data-parser.mjs(text/plain、JSON、Content-Type なしで FormDataParseError、bodyUsed=false)
- 確かめたか: 動かした

### F-5 部分のヘッダーに UTF-8 でないバイトがあると、FormDataParseError でなく TypeError が出る
- 場所: packages/multipart-parser/src/lib/multipart.ts の decodeUtf8(fatal)、packages/form-data-parser/src/lib/form-data.ts の parseFormData(part.name を読むのが try の外)
- 内容: README は「ほかの解析の失敗は FormDataParseError で包む」と書きますが、ヘッダーの復号の失敗は TypeError のまま出ます。README の例の分岐(instanceof FormDataParseError なら 400)は通らず、else の throw で 500 になります。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: probes/p01-form-data-parser.mjs(F-86 の行)、probes/p10-middleware.mjs(suppressErrors なしで TypeError)、probes/p25-future-utf8.mjs(future 版でも同じ。正しい UTF-8 のヘッダーの対照つき)
- 確かめたか: 動かした

### F-6 suppressErrors が uploadHandler の例外まで抑え、アクションが空のフォームで走る
- 場所: packages/form-data-middleware/src/lib/form-data.ts の createFormDataMiddleware(上限のエラー以外はすべて抑える)
- 内容: README は「malformed-body parse errors」を抑えると書きます。実装は uploadHandler の例外(保存先の障害など)も抑え、ほかのテキスト項目も消えた空の FormData でアクションを走らせます。エラーはどこにも残りません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: probes/p10-middleware.mjs(N-01 の行。suppressErrors: false では例外が出る対照つき)
- 確かめたか: 動かした

### F-7 future の multipart で、部分の body に触れたり途中まで読んだりして次へ進むと、永久に止まる
- 場所: packages/multipart-parser/src/lib/future/multipart.ts の MultipartPart.body と PartContent.settle
- 内容: README は「読まなかった内容は次へ進むときに捨てる」と書きます。part.body を取り出しただけ、または reader で 1 チャンク読んで releaseLock して次へ進むと、パーサーは待ちのまま止まり、イベントループが空になっても解決しません。form-data-parser/future でも、処理関数が 1 チャンク読んで releaseLock すると止まりました。サーバーでは要求が返らず、接続が残ります。JSDoc には「body に触れると、読み終えるか cancel するまで次の部分を返さない」とありますが、README にはありません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: probes/p03-future-partial.mjs(モードごとに実行。none、all、reader-cancel、forawait-break は終わり、reader-release と body-no-read は止まる)、probes/p11-future-parser.mjs(W-22c)
- 確かめたか: 動かした

### F-8 HTTP/2 で本文のない要求を取り消しても request.signal が中止されない
- 場所: packages/node-fetch-server/src/lib/request-abort.ts の observeResponseForRequestLifecycle、request-listener.ts の RequestBodySource
- 内容: 03 章は「クライアントが切断すると request.signal を中止する」と書き、HTTP/2 でも同じリスナーが動くと書きます。HTTP/2 の GET を RST_STREAM で取り消しても、セッションごと壊しても、処理関数が終わるまで中止されませんでした。対照として、HTTP/1.1 の GET の切断と、HTTP/2 で本文を送っている途中の POST の取り消しでは中止されました。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: probes/p16-abort-control.mjs、probes/p15-http2.mjs
- 確かめたか: 動かした

### F-9 絶対形式の要求ターゲットで request.url のホストとパスが崩れる
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の createRequestWithLifecycle(`${protocol}//${host}${req.url}`)
- 内容: `GET http://other.example/x HTTP/1.1` を Node は受け付け、request.url は `http://h.examplehttp//other.example/x` になります(ホストに http が付き、パスも変わる)。Host にポートがあると URL を作れずに 500 になります。RFC 9112 はサーバーに絶対形式の受け付けを求めます。範囲の文書は何も言いません。任意のホストにはできませんでした(@ などを含むターゲットは Node が 400 で拒む)。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p04-node-fetch-server.mjs、probes/p05-request-target.mjs、probes/p06-absolute-form.mjs
- 確かめたか: 動かした

### F-10 onError が Response でない値を返すか、その本文が失敗すると、何も送らずに接続を閉じる
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の createErrorResponse と sendErrorResponse
- 内容: onError が文字列や数値を返すと、Response として書こうとして失敗し、何も送らずに接続を閉じます。onError の応答の本文が error になる場合も同じです。既定の 500 にも戻りません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p04-node-fetch-server.mjs(C-03、C-04 の行)
- 確かめたか: 動かした

### F-11 createRequestListener の protocol に "https"(コロンなし)を渡すと、すべての要求が 500 になる
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の getRequestProtocol。serve.ts の normalizeProtocol はコロンを補う
- 内容: serve() では README のとおり 'https' でも 'https:' でも動きますが、createRequestListener はコロンを補わず、`https//h/p` を URL にできずに毎回 500 になります。03 章の表は "https:" を例に挙げるだけです。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p14-proxy-headers.mjs(最後の行)
- 確かめたか: 動かした

### F-12 HTTP/1.1 の応答で、接続固有のヘッダーとフレーミングのヘッダーをそのまま書く
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の writeResponseHead(HTTP/1 の分岐)
- 内容: HTTP/2 では接続固有のヘッダーを除きますが、HTTP/1.1 では Connection、Keep-Alive、Transfer-Encoding をそのまま書きます。Transfer-Encoding: chunked と Content-Length が両方付いた応答が出ました。上流の fetch の応答を返すと、上流の connection: keep-alive が、クライアントの Connection: close より優先されました。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p04-node-fetch-server.mjs(F-34 の行)、probes/p12-framing.mjs(proxy の行)
- 確かめたか: 動かした

### F-13 `await using` で FetchServer を破棄すると、終わらない要求があるときに出口がない
- 場所: packages/node-fetch-server/src/lib/serve.ts の Symbol.asyncDispose(stop() を強制なしで呼ぶ)
- 内容: README の stop() は処理中の要求を待ち、例では自分で 30 秒のタイマーを置きます。asyncDispose には締め切りも強制もないので、await using のブロックを抜けるときに終わらない要求があると、永久に待ちます。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p09-serve-abort.mjs(W-14 の行。stop() は 1 秒後も終わらない)。asyncDispose が stop() を呼ぶことは serve.ts で読んだだけ
- 確かめたか: 動かした(stop() の待ち)、読んだだけ(asyncDispose との対応)

### F-14 応答の本文のストリームが止まると、書き込みに出口がない
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の writeResponseBody
- 内容: 本文が enqueue も close もしないまま止まると、クライアントが閉じるまで接続と読み取りが残ります。応答の締め切りはありません(Node の requestTimeout は要求を受け取るまでだけ)。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p04-node-fetch-server.mjs(W-11 の行)
- 確かめたか: 動かした

### F-15 「空の multipart は部分なし」が、入力の形によって成り立たない
- 場所: multipart-parser.README.md の Low-level API。実装は multipart.ts の parseMultipart(空の Uint8Array だけ特別扱い)
- 内容: parseMultipart(空の Uint8Array) は部分なしで終わりますが、空の iterable、空のストリーム、0 バイトの本文の要求は「Multipart stream not finished」で失敗します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: probes/p02-multipart.mjs(F-57 の行)
- 確かめたか: 動かした

### F-16 multipart-parser README の「multipart/form-data を確かめる」と「すべての multipart/*」が食い違う
- 場所: multipart-parser.README.md の Usage と Features
- 内容: 実装は multipart/* をすべて受け付けます(multipart/mixed も form-data として解析しました)。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: probes/p01-form-data-parser.mjs(F-51 の行)
- 確かめたか: 動かした

### F-17 中止の後に起きた本当のエラーがどこにも残らない
- 場所: packages/fetch-router/src/lib/middleware.ts の getRejectionReason の使い方、node-fetch-server の isRequestAbortError
- 内容: 中止の後に処理関数が無関係のエラーで失敗すると、router は中止の理由で reject し(決定記録 011 のとおり)、node-fetch-server は中止をログしません。元のエラーは cause にも残りません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p08-router-abort.mjs(W-01/F-76 の行)
- 確かめたか: 動かした

### F-18 methodOverride が GET、HEAD、OPTIONS への書き換えを受け付け、置き場所の誤りを黙って無視する
- 場所: packages/method-override-middleware/src/lib/method-override.ts
- 内容: POST に _method=GET を付けると GET のルートが走ります。formData() より前に置くと、_method は黙って無視されます(エラーも警告もない)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p10-middleware.mjs(F-09、F-47 の行)
- 確かめたか: 動かした

### F-19 MultipartParser.write() の部分を読まずに次の write() を呼ぶと、部分が黙って失われる
- 場所: packages/multipart-parser/src/lib/multipart.ts の write(遅延評価のジェネレーター)
- 内容: README は「チャンクごとにすべて消費する」と書くだけです。守らないと、どちらの部分も返らず、finish() も例外を出しませんでした。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p02-multipart.mjs(F-84 の行)
- 確かめたか: 動かした

### F-20 処理関数が Response でない値を返しても router.fetch はそのまま resolve する
- 場所: packages/fetch-router/src/lib/middleware.ts の runMiddleware(処理関数の戻り値を検査しない)
- 内容: undefined や文字列で resolve します。ミドルウェアの場合は Error で reject するので、扱いがそろっていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p07-router.mjs(F-03、F-04 の行)
- 確かめたか: 動かした

### F-21 未知の charset の filename* で、名前が崩れ、参照のたびにスタックつきのログが出る
- 場所: @remix-run/headers の content-disposition(decodeFilenameSplat)
- 内容: filename に戻らず「%zzã」のような名前になり、part.filename を読むたびに console.error が出ます。送り手がログを増やせます。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p01-form-data-parser.mjs(S-02 の行)
- 確かめたか: 動かした

### F-22 ヘッダーを途中まで送った接続があると stop() が最大 60 秒待つ
- 場所: packages/node-fetch-server/src/lib/serve.ts の stop()(0 バイトの接続だけを閉じる)
- 内容: README は待機中と 0 バイトの接続をすぐ閉じると書きます。ヘッダーの途中の接続はどちらでもなく、Node の headersTimeout(60 秒)まで stop() が終わりません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p09-serve-abort.mjs(W-27 の行)
- 確かめたか: 動かした

### F-23 下流が throw すると logger() は何もログしない
- 場所: packages/logger-middleware
- 内容: 03 章の表は「要求と下流の応答をログする」と書きます。例外のときは 1 行も出ません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p17-static.mjs(F-91 の行)
- 確かめたか: 動かした

### F-24 ミドルウェアが下流の応答を捨てると、その本文は cancel されない
- 場所: packages/fetch-router/src/lib/middleware.ts
- 内容: 中止のときは本文を cancel しますが、ミドルウェアが別の Response を返して下流の応答を捨てたときは cancel しません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p07-router.mjs(F-07 の行)
- 確かめたか: 動かした

### F-25 stable の parseFormData は途中で止めたときに本文を cancel しない
- 場所: packages/multipart-parser/src/lib/read-stream.ts
- 内容: future 版は cancel します(README のとおり)。stable 版は releaseLock だけです。node-fetch-server の下では Node が残りを捨てるので、害は見つけていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p11-future-parser.mjs(C-16 の 2 行)、probes/p02b-rest.mjs(W-21 の 2 行)
- 確かめたか: 動かした

### F-26 trustProxy で X-Forwarded-For の左端と Forwarded の最初の要素を使う
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の getForwardedClientAddress、getForwardedHost
- 内容: README は「ヘッダーを上書きするプロキシ」を前提にしています。付け足すプロキシ(よくある設定)の後ろでは、左端は送り手が決められます。README の速度制限の例はこの値を使います。どれを使うかは文書にありません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p14-proxy-headers.mjs(V-09、S-18 の行)
- 確かめたか: 動かした

### F-27 処理関数が同期で undefined か null を返すと、プロセスが落ちる
- 場所: packages/node-fetch-server/src/lib/request-listener.ts の createRequestListener(isPromiseLike(response) が try の外にある。246 行の isPromiseLike は null や undefined で例外になる)
- 内容: 例外は Node の 'request' イベントから外へ出て、捕まえられない例外になり、プロセスが exit=1 で終了しました。uncaughtException を拾っている場合は、応答が返りません。対照として、async の処理関数が undefined を返すと 500 になります。serve() も同じリスナーを使います。
- 種類: バグ
- 重さ: 高
- 再現: probes/p18b-crash.mjs(/ok に 200 を返した後、/other で落ちる)、probes/p18-sync-undefined.mjs(3 つのモード)
- 確かめたか: 動かした

### F-28 future の uploadHandler が終わらないと parseFormData に出口がない
- 場所: packages/form-data-parser/src/lib/future/form-data.ts
- 内容: 保存先が応答しないとき、締め切りも中止の伝わり方もありません(処理関数に signal は渡りません)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p11-future-parser.mjs(W-20 の行)
- 確かめたか: 動かした

### F-29 後ろの部分で上限を超えたとき、保存済みのファイルが残る
- 場所: form-data-parser(stable と future)
- 内容: 処理関数がすでに保存したファイルを、誰が消すのかが文書にありません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: probes/p11-future-parser.mjs(W-29 の行)
- 確かめたか: 動かした

### F-30 処理関数が返した保存先の文字列を、同じ名前のテキスト項目で偽れる
- 場所: form-data-parser.README.md の Usage の例(formData.get('user-avatar') を保存先として使う)と form-data-middleware.README.md の Custom File Upload Handler
- 内容: テキスト項目は同じ名前で FormData に入ります。ファイルの部分を送らずに user-avatar=/uploads/someone-elses-file を送ると、例のコードは送り手が決めた文字列を保存先として扱います。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: probes/p19-spoof-upload-value.mjs(ファイル、multipart のテキスト、urlencoded の 3 通り)
- 確かめたか: 動かした

---

## 集計

- 固定した 239 行の判定: 実装だけ 129、見ていない 35、文書どおり 43、未決 19、食い違い 5、文書内の食い違い 3、ほかの文書だけ 3、検査なし 2。
- 当たり(食い違い、文書内の食い違い、未決)は 239 行中 27 行(11%)です。見ていない 35 行を除くと 204 行中 27 行(13%)です。
- 確かめ方: 動かした 193 行、読んだだけ 11 行、見ていない 35 行。当たりの行はすべて動かしました。
- 出どころごとの当たり: 自由 98 行中 13、待ち 32 行中 6、相手側 8 行中 1、値 19 行中 1、入力の構造 31 行中 2、否定形の言い切り 25 行中 2、コールバック 26 行中 2。
- 初期分類との突き合わせ: 「黙っている」とした 207 行のうち、当たり 25、実装だけ 127、根拠あり(文書どおり、ほかの文書だけ)23、検査なし 2、見ていない 30 です。「根拠あり」とした 32 行のうち、根拠どおり 23、当たり 2(F-53、F-54)、実装だけ 2、見ていない 5 です。
- 照合で足した行(実装から)は 5 行です(X-01〜X-05)。うち当たり 4 行(未決 3、食い違い 1)。固定した行とは分けて数えます。
- 項目は 30 件です。高は I-1、I-2、I-27 の 3 件、中は I-3〜I-14 と I-30 の 13 件、低は I-15〜I-26、I-28、I-29 の 14 件です。項目ごとの重さは台帳の重さの列と同じです。

## 弱点

- 判定は私(1 つの AI)が付けました。別の手で確かめ直していません。
- 既存のテストは照合の後半に動かしました(最初ではありません)。src と test を work/tests/ に写し、npm の remix@3.4.0 の依存で `remix test` を実行しました。multipart-parser 158/158、form-data-parser 83/83、form-data-middleware 42/42、fetch-router 208/208、node-fetch-server は 113 件中 112 件が通り、1 件はこの環境で IPv6 が使えないための失敗でした(probes/existing-tests.out)。依存は兄弟パッケージの src ではなく npm の dist です。見逃した理由の列は、X-01、W-22、N-01 だけテストを読んで確かめ、ほかは推測です。
- probes/p02-multipart.mjs は W-22 の行で止まり、後ろの行が実行されませんでした。その行は probes/p02b-rest.mjs に分けて動かし直しました(W-21 の stable の行は、最初の形では本文が終わらないために止まったので、部分を 2 つにして直しました)。
- 動かしたのは npm の remix@3.4.0 の dist です。src と dist が一致することは、エラーメッセージと行の形を見ただけで、全体は比べていません。
- 確かめた環境は Linux の Node 24.24.0 だけです。IPv6 が使えず、hostname '::' の行は確かめられませんでした。
- 09 章のブラウザー側(フレーム、送信、finished)、render()、data-schema の行は見ていません(35 行)。
- 根拠のある行を出どころごとに 2 行以上動かす決まりは、相手側と入力の構造では根拠のある行が 1 行ずつしかなく、1 行ずつになりました。
- 時間の行(W-09 の 300 秒、W-27 の 60 秒)は、Node の既定値を読んだだけで、その時間まで待っていません。
- Remix 3.4.0 は私の学習より後に出た可能性があります。文書を読む前の予想は使っていません。

## 出力とハッシュ

- 入力の台帳 in/ledger-before-collation.tsv の sha256 は 7e2a7ad2…6b2326a で、同じフォルダの .sha256 と一致しました。固定した行の 1〜9 列(問いと初期分類を含む)は書き換えていません(突き合わせて確かめました)。
- ledger-final.tsv: 固定した 239 行と、照合で足した 5 行(X-01〜X-05、出どころは「実装から」)。sha256 は ledger-final.sha256 にあります。
- 判定の元データ: work/judg.txt と work/build.py(ledger-final.tsv はこの 2 つから作りました)。
- 既存のテストの実行に使った写し: work/tests/(実装の src と test の写し)。

## 開いたファイルの範囲

- spec/ の 8 本、in/criteria.md と台帳。
- alldocs/ のうち packages の static-middleware、csrf-middleware、compression-middleware、logger-middleware、method-override-middleware、node-fetch-server の README(grep で該当箇所だけ)。
- /home/user/src17/remix-3.4.0/packages の node-fetch-server、multipart-parser、form-data-parser、form-data-middleware、fetch-router(middleware.ts と router.ts の一部)、method-override-middleware、csrf-middleware(csrf.ts の一部)、static-middleware(grep)、response(grep)の src と、いくつかの *.test.ts(grep と該当行)。
