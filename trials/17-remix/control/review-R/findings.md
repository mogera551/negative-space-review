# Remix 3.4.0 レビューの結果(要求の扱い、フォーム、マルチパート)

- 始めた時刻: 2026-12-15 14:45:52 UTC(`date -u`)
- 終えた時刻: 2026-12-15 15:08:16 UTC(`date -u`)
- 対象: remix@3.4.0(npm、/home/user/arms17/R/app に入っているもの)と、実装の書き出し /home/user/src17/remix-3.4.0(タグ remix@3.4.0、コミット 83d5fe3)
- 動かした環境: Linux、Node 24.24.0(/opt/node24dl/node-v24.24.0-linux-x64)。確かめのコードは /home/user/arms17/R/probes/ にあります。実行は `cd /home/user/arms17/R/probes && export PATH=/opt/node24dl/node-v24.24.0-linux-x64/bin:$PATH && node <ファイル>` です(probes/node_modules は ../app/node_modules へのリンクです)。

## 脆弱性らしきもの(先に挙げます)

1. **F-01(高)中止された配信のたびにファイル記述子が 1 つ漏れる。** `staticFiles()` が配る大きいファイルを、クライアントが受け取り始めてから切断する、を繰り返すと、1 回ごとに記述子が 1 つ残ります。100 回で 100 個残りました。上限を 128 に下げたプロセスでは、150 回の後に `EMFILE` になり、普通の GET も失敗しました(p36、p36b)。認証のいらない要求だけで、サーバー全体が止まります。原因は `packages/fs` の `streamFile` が `cancel` を持たないことで、`node-fetch-server` の切断時の取り消しと、ルーターの HEAD の取り消しが、どちらも記述子を閉じません。
2. **F-02(中)HEAD 要求で応答本文のストリームが取り消されない。** ハンドラーが返したストリームを `node-fetch-server` は読まずに捨てるので、ストリームが持つ資源(ファイル記述子など)が残ります。`fs.createReadStream` のストリームを返すハンドラーに HEAD を 200 回送ると、記述子が 192 個増え、GC の後も残りました(p04)。
3. **F-03(中)応答の Content-Length と本文の長さが合わないとき、そのまま書く。** 宣言より長い本文(1 つの塊)は全部書かれ、短い本文は接続を閉じずに次の応答が続きます。keep-alive の接続で、余ったバイトが次の応答として読まれうる形です(p14)。
4. **F-04(中)上限の値に NaN を渡すと、上限が黙って外れる。** `maxFileSize: NaN` で 200 MiB のファイルが通り、`maxFiles: NaN` で既定の合計上限(41 MiB)を超える 60 MiB が通りました(p10)。`Number(process.env.X)` のような書き方で起こります。
5. **F-05(中)要求の頭を途中まで送った接続が 1 つあると、`server.stop()` が終わらない。** Node の既定の設定で 100 秒待っても終わりませんでした(p19、p19b)。
6. **F-06(中)absolute-form の要求(`GET http://host/path HTTP/1.1`)で、`request.url` のホストが固定したホストから外れる。** `host: 'app.example'` を指定していても、`request.url` は `http://app.examplehttp//app.example/abs` になります(p02)。ホストの検査を通った後に、検査していないホスト名ができます。
7. **F-07(中)`trustProxy` で、`Forwarded` にない項目を、クライアントが付けた `X-Forwarded-*` から補う。** プロキシが `Forwarded: for=...;proto=...` だけを付ける構成だと、クライアントの `X-Forwarded-Host: evil.example` が `request.url` のホストになります(p13)。
8. **F-28(中)読まれなかった要求本文が残ると、同じ keep-alive の接続の次の要求が止まり、約 6 秒後に切られる。** 経路のない POST への 404、本文を読む前の 403、安定版の上限超過の 413 のあとで起きました(p39、p39c、p39d)。1 つの接続の中の話で、ほかの利用者の接続には広がりません。
9. **F-08(中)README の Low-level API の例は、応答本文のストリームが途中で失敗すると、プロセスごと落ちる。** catch の中の `res.writeHead(500)` が `ERR_HTTP_HEADERS_SENT` を投げ、処理されない reject になります(p23)。
10. **F-29(中)future 版で、uploadHandler がアップロードを途中まで読んで取り消さずに戻ると、解析がいつまでも終わらない。** 先頭だけ読んで中身を検査し、拒む、という書き方で、要求ごとに解析と接続が残り続けます(p40)。

---

## 一覧

### F-01 ファイルのストリームが cancel で閉じず、中止された配信ごとにファイル記述子が漏れる
- 場所: 実装 `packages/fs/src/lib/fs.ts` 61〜80 行(`streamFile`。`pull` しかなく `cancel` がない。`fs.createReadStream(...).iterator()` を `stream()` の呼び出し時にすぐ作る)。この関数を、`packages/static-middleware/src/lib/static.ts` 174 行(`openLazyFile`)と `packages/response/src/lib/file.ts` 291、306 行(`file.stream()`)が使う。取り消しを送る側は `packages/node-fetch-server/src/lib/request-abort.ts` 25〜32 行(`close()` が `responseReader.cancel()` を呼ぶ)と `packages/fetch-router/src/lib/router.ts` 259〜270 行(`headResponse` が `body.cancel()` を呼ぶ)。
- 内容: 応答本文の `ReadableStream` に `cancel` がないため、取り消されても中の `fs.ReadStream` が壊されず、ファイル記述子が閉じません。GC の後も残ります。次の 3 つの経路で起きます。(1) `staticFiles()` や `createFileResponse()` で配っている途中にクライアントが切断する。(2) GET の経路に HEAD を送り、ルーターが GET の応答の本文を取り消す。(3) `openLazyFile(...).stream()` を作っただけで使わない(作った時点で開く)。12 章と決定記録 011 は、中止のときは本文を取り消して止める、と書いており、取り消せば資源が返ることを前提にしています。決定記録 011 の「late response bodies are cancelled」も、この本文では資源を返しません。
- 種類: バグ
- 重さ: 高(認証のいらない要求の繰り返しで、記述子が尽きてサーバー全体が止まる)
- 再現: `probes/p36-static-abort-fd-leak.mjs`(`node --expose-gc`。最後まで読む 100 回では記述子が 23→23、最初の塊で切断する 100 回では 23→123)。`probes/p36b-static-abort-emfile.mjs`(`(ulimit -n 128; node p36b-static-abort-emfile.mjs)`。150 回の切断の後、普通の GET が `ECONNRESET`、サーバー側に `EMFILE`)。`probes/p04b-head-fd-leak-lazyfile.mjs`(ルーターの GET 経路への HEAD 200 回で 223→423)。`probes/p04c-lazyfile-cancel.mjs`(HTTP なしの切り分け。`openLazyFile().stream()` を cancel しても 100 個残る。対照の `Readable.toWeb(fs.createReadStream())` は残らない)。
- 確かめたか: 動かした
- 補足: `packages/fs` は依頼の中心のパッケージの外ですが、要求の中止の経路で起きるので挙げました。既存のテストが見つけなかった理由は、`node-fetch-server` のテストが取り消しを「cancel が呼ばれたか」で見ており、呼ばれた側が資源を返すかを見ていないからだと考えます(読んだだけ)。

### F-02 HEAD 要求のとき、node-fetch-server が応答本文を取り消さない
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 190〜193 行(`sendResponseForRequest`)、887〜891 行(`writeResponse`)。文書 `spec/node-fetch-server.README.md`「Streaming Responses」、`spec/011-cooperative-request-aborts.md`「What the router does now」3。
- 内容: メソッドが HEAD のとき、`res.end()` だけを呼び、`response.body` を読みも取り消しもしません。ストリームの `cancel` は呼ばれず、元の資源(ファイル記述子、DB のカーソル、描画の続き)が残ります。`fs.createReadStream` を `Readable.toWeb` で包んだ本文は、cancel すれば記述子を閉じます(p04c の対照 C)が、HEAD では cancel されないので 200 回で 192 個残りました。ルーターの GET 経路に落ちる HEAD はルーターが取り消しますが、HEAD を直接受けるハンドラー、`serve()` に直接渡したハンドラー(README の例はメソッドを見ずにストリームを返すものがある)、ルーターの前で応答するミドルウェアでは取り消されません。決定記録 011 は、使われなかった本文を取り消すことを決めていますが、HEAD の扱いには触れていません。
- 種類: バグ
- 重さ: 中
- 再現: `probes/p03-head-body-cancel.mjs`(HEAD では cancel が呼ばれない。対照の GET の途中切断では呼ばれる)。`probes/p04-head-fd-leak.mjs`(`node --expose-gc`。GET 200 回で 23→31、HEAD 200 回で 31→223)。
- 確かめたか: 動かした
- 補足: 既存のテスト(request-listener.test.ts 1131 行付近「truncates the response body when the request method is HEAD」)は、本文が書かれないことだけを見ており、取り消しを見ていません。

### F-03 応答の Content-Length と本文の長さの食い違いを検査せず、そのまま書く
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 939 行(`parseContentLength`)、960〜1025 行(`writeResponseBody`、とくに 995〜999 行)。文書はどこも決めていない。
- 内容: アプリが `content-length: 5` を付けて、10 バイトの本文を 1 つの塊で返すと、10 バイト全部をソケットに書きます。同じ接続の次の応答は、その後ろに続きます。本文が 2 つの塊のときは、2 つ目が黙って捨てられました。本文が宣言より短い(2 バイト)ときは、接続を閉じずに次の応答を書き、クライアントは次の応答の頭を本文の残りとして読みます。node の http クライアントは余りを捨てて新しい接続を使いましたが(p15)、ほかのクライアントや中継が余りを次の応答として読むと、別の要求への応答が混ざります。Content-Length は、上流の `fetch()` の応答(復号した本文に圧縮時の長さが残る)を返すときや、ファイルが途中で変わったときに食い違います。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `probes/p14-content-length-mismatch.mjs`(生のバイトを表示。`/long1` で `helloEXTRAHTTP/1.1 200 ...`、`/short` で `hiHTTP/1.1 200 ...`)。`probes/p15-content-length-desync-client.mjs`(node の http クライアントから見た結果)。
- 確かめたか: 動かした

### F-04 上限の値を検査せず、NaN を渡すと上限が黙って外れる
- 場所: 実装 `packages/multipart-parser/src/lib/multipart.ts` 368〜372 行(既定値)、573〜579 行(`#append` の比較)、243〜245 行(`maxHeaderSize` が NaN なら Infinity にする)。`packages/form-data-parser/src/lib/form-data.ts` 280〜286 行(既定の `maxTotalSize = maxFiles * maxFileSize + 1MiB`)、319 行(`++fileCount > maxFiles`)。future 版も同じ。文書 `spec/form-data-parser.README.md`「Usage」の上限の段落、`spec/multipart-parser.README.md`「Size Limits」。
- 内容: 上限は `>` で比べるだけなので、NaN との比較は常に偽になり、上限がなくなります。さらに `maxTotalSize` の既定値は `maxFiles * maxFileSize` から作るので、`maxFiles` か `maxFileSize` の一方が NaN なら、合計の上限もなくなります。`maxHeaderSize` だけは NaN を Infinity として明示的に扱っています(243 行)。文字列(`"1048576"`)は比較で数に変わるので効きました。文書は上限の値の形(数であること、NaN や負の数の扱い)を決めていません。
- 種類: 文書が決めていない
- 重さ: 中(設定の誤りが前提だが、誤ると上限を超えた入力が通り、メモリを使い切りうる)
- 再現: `probes/p10-limit-values-unchecked.mjs`(`node --max-old-space-size=2048`)。既定では止まる 200 MiB のファイルが `maxFileSize: NaN` で受理、既定では止まる 60 ファイル 60 MiB が `maxFiles: NaN` で受理、3000 パートが `maxParts: NaN` で受理。
- 確かめたか: 動かした

### F-05 要求の頭を途中まで送った接続があると、serve().stop() が終わらない
- 場所: 実装 `packages/node-fetch-server/src/lib/serve.ts` 229〜263 行(`stop`)、186〜196 行(`trackSocket`)。文書 `spec/node-fetch-server.README.md`「Graceful Shutdown」。
- 内容: README は、stop() は idle の接続と 0 バイトの接続をすぐ閉じ、処理中の要求の終わりを待つ、と書いています。要求行だけを送って止まっている接続は、どちらにも入りません。`pendingRequests` は 0 のままで、`bytesRead` は 0 でないので閉じられず、Node の `server.close()` の後は頭の待ち時間(headersTimeout)の検査も働かないようで、待ち続けます。`headersTimeout: 4000` を指定しても 8 秒で終わらず、既定の設定では 100 秒待っても終わりませんでした。README の例は 30 秒後に `stop(true)` へ切り替えるので、その例どおりなら止まります(待っている最中の `stop(true)` で終わることは `probes/p19d-stop-escalate.mjs` で確かめました)。切り替えないコード(`await using` の `Symbol.asyncDispose` は `stop()` を呼ぶだけ)は止まりません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `probes/p19-stop-partial-headers.mjs`(対照の 0 バイトの接続は 1ms で終わる。要求行だけの接続は 8 秒たっても終わらない)。`probes/p19b-stop-partial-headers-default.mjs`(既定の設定で 100 秒。結果は `probes/p19b.out`)。
- 確かめたか: 動かした
- 補足: node:http だけで `server.close()` を呼んでも同じく終わりませんでした(`probes/p19c-plain-node-close.mjs`)。原因は Node 自体の動きですが、`serve()` は接続を自分で数えて管理すると README で約束しており、この接続を閉じる手段を持っていません。

### F-06 absolute-form の request-target で、request.url のホストが壊れる(host オプションで固定していても)
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 423 行(`` `${protocol}//${host}${req.url}` ``)、446〜456 行(`validateRequestTarget` はバックスラッシュだけを見る)。文書 `spec/node-fetch-server.README.md`「Custom Node.js Servers」(host オプションは `request.url` のホストを上書きする、ホストは検査する)、`spec/03-request-handling.md`「createRequestListener」(protocol、host、入ってきたパスから完全な URL を作る)。
- 内容: HTTP/1.1 は absolute-form(`GET http://app.example/abs HTTP/1.1`)を受けることになっていますが、実装は `req.url` を origin-form と決めてつなぎます。結果は `http://app.examplehttp//app.example/abs` で、ホストは `app.examplehttp`、パスは `//app.example/abs` になります。ホストの検査は、つなぐ前の `app.example` に対して行うので、できあがったホストは検査されません。`OPTIONS *` も `http://good.example*/` になります。ルーターに通すと 404 になりました。オリジンの比較(CSRF の検査など)やホストでの振り分けが、検査されていないホストを見ます。
- 種類: バグ
- 重さ: 中
- 再現: `probes/p01-request-target.mjs`(host オプションなし)、`probes/p02-absolute-form-host.mjs`(`host: 'app.example'`)、`probes/p02b-absolute-form-router.mjs`(ルーターで、origin-form は 200、absolute-form は 404)。
- 確かめたか: 動かした

### F-07 trustProxy で、Forwarded にない項目を X-Forwarded-* から補う
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 648〜656 行(proto)、658〜666 行(host)、674〜683 行(for)。文書 `spec/node-fetch-server.README.md`「Trusted Proxy Headers」(「For the host, Forwarded takes precedence over X-Forwarded-Host」)、`spec/03-request-handling.md`「createRequestListener」。
- 内容: 優先は項目(host、proto、for)ごとに決まり、`Forwarded` に `host` がなければ `X-Forwarded-Host` を使います。標準の `Forwarded: for=...;proto=...` だけを付けて上書きするプロキシの後ろでは、クライアントが付けた `X-Forwarded-Host: evil.example` が `request.url` のホストになりました。`for=_hidden`(難読化した名前)のときは、クライアントの `X-Forwarded-For: 10.0.0.1` が `client.address` になりました。README は「these headers を上書きするプロキシ」に限ると書いていますが、「Forwarded が優先」という書き方からは、`Forwarded` を付けるプロキシなら安全と読めます。項目ごとに補うことは書いていません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `probes/p13-trustproxy-mixed.mjs`
- 確かめたか: 動かした

### F-08 README の Low-level API の例は、本文のストリームが途中で失敗するとプロセスが落ちる
- 場所: 文書 `spec/node-fetch-server.README.md`「Low-level API」の例(catch の中の `res.writeHead(500, ...)`)。
- 内容: `sendResponse()` がヘッダーを送った後で本文のストリームが失敗すると、例の catch が `res.writeHead(500)` を呼び、`ERR_HTTP_HEADERS_SENT` が投げられます。リスナーは async 関数なので、処理されない reject になり、Node 24 の既定でプロセスが終了コード 1 で落ちました。例をそのまま使うと、1 つの要求の本文の失敗で、サーバー全体が止まります。
- 種類: その他(文書の例の誤り)
- 重さ: 中
- 再現: `probes/p23-lowlevel-readme-example.mjs`(`exit=1`、`ERR_HTTP_HEADERS_SENT`)
- 確かめたか: 動かした

### F-09 suppressErrors が、uploadHandler の誤りなど、本文の形と関係のない誤りまで抑える
- 場所: 実装 `packages/form-data-middleware/src/lib/form-data.ts` 86〜96 行(上限の誤り以外をすべて捕まえる)。文書 `spec/form-data-middleware.README.md`「Suppress Parse Errors」(「suppress those malformed-body parse errors」)、`spec/form-data-parser.README.md`(「Errors thrown or rejected by your uploadHandler are not wrapped」)。
- 内容: `suppressErrors: true` のとき、上限の誤り以外は何でも捕まえて空の `FormData` にします。uploadHandler が保存先の失敗(例: ディスクがいっぱい)で投げても、アクションは空のフォームで動き、誤りはどこにも出ません。先に読めていたテキスト欄(`title`)も消えます。不正な UTF-8 の `TypeError`(F-10)も同じく抑えられます。README は「壊れた本文の解析誤り」を抑えると書いており、form-data-parser の README は uploadHandler の誤りを解析誤りと区別しています。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `probes/p07-suppress-upload-handler-error.mjs`(stable と future のどちらも、`suppressErrors=true` で 200 `{"handlerRan":true,"entries":[]}`)
- 確かめたか: 動かした

### F-10 パートのヘッダーやテキストに不正な UTF-8 があると、FormDataParseError に包まれない TypeError が出る
- 場所: 実装 `packages/multipart-parser/src/lib/multipart.ts` 653〜658 行(`fatal: true` の TextDecoder)、730〜736 行(`headers`)、795〜797 行(`text`)。`packages/form-data-parser/src/lib/form-data.ts` 314〜330 行(`part.name`、`part.isFile`、`part.text` を、包む try の外で読む)。future 版は `packages/form-data-parser/src/lib/future/form-data.ts` 353〜357 行。文書 `spec/form-data-parser.README.md`(「Other failures while parsing the request body are wrapped in FormDataParseError」、「Drop-in replacement for request.formData()」)、`spec/multipart-parser.README.md` の例(`MultipartParseError` なら 400、それ以外は 500)。
- 内容: ファイル名や欄の名前に UTF-8 でないバイト(Latin-1 の é = 0xE9 など)があると、`parseFormData` は `TypeError: The encoded data was not valid for encoding utf-8` をそのまま投げます。テキスト欄の本文に不正なバイトがある場合、安定版は `TypeError`、future 版は `FormDataParseError` で、両者がそろっていません。native の `request.formData()` は U+FFFD に置き換えて受理し、urlencoded の経路(form-data.ts 209 行、`fatal` なし)も置き換えます。multipart-parser の README の例に従うと、クライアントの入力の誤りが 500 になります。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `probes/p06-invalid-utf8.mjs`、`probes/p18-native-differential.mjs`(最後の行)
- 確かめたか: 動かした

### F-11 後のパートで誤りが出ると、先に uploadHandler が保存したファイルが残り、知らせる手段がない
- 場所: 実装 `packages/form-data-parser/src/lib/form-data.ts` 314〜330 行、future 版 353〜374 行。文書 `spec/form-data-parser.README.md`「Usage」(uploadHandler で保存して鍵を返す例)、`spec/form-data-middleware.README.md`「Custom File Upload Handler」。
- 内容: 1 つ目のファイルを uploadHandler が保存した後で、2 つ目が `maxFileSize` を超える、本文が途中で切れる、閉じ区切りが壊れている、のどれかが起きると、`parseFormData` は投げるだけで、保存済みのものは呼び出し側に返りません。アクションは動かないので、アプリは消す相手を知りません。future 版では、上限を超えた 2 つ目のファイルにも uploadHandler が呼ばれます。multipart-parser の README は「パートを処理しても、メッセージ全体が正しいとは限らない」と書いていますが、form-data-parser とミドルウェアの README は、失敗したときに保存済みのファイルをどうするかを書いていません。途中で切断する要求を繰り返すと、使われないファイルがたまります。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `probes/p27-orphan-uploads.mjs`
- 確かめたか: 動かした

### F-12 クライアントの入力の誤り(上限超過、壊れた本文)が、既定の構成で 500 になり、サーバーの失敗として記録される
- 場所: 実装 `packages/form-data-middleware/src/lib/form-data.ts` 86〜96 行、`packages/node-fetch-server/src/lib/request-listener.ts` 220〜231 行。文書 `spec/12-errors-and-cancellation.md`「Return expected failures as responses」「Handle uncaught action and middleware errors」、`spec/form-data-middleware.README.md`「Limit Multipart Growth」「Suppress Parse Errors」。
- 内容: `formData()` は上限の誤りも解析の誤りも投げ、ルーターは reject し、`createRequestListener` は 500 を返して `onError` に渡します。`maxFileSize` 超過、閉じ区切りなし、境界の後ろが不正の 3 つとも 500 で、`onError` に届きました。12 章は、想定できる失敗は応答として返すと書き、multipart-parser の README の例は 413 と 400 に分けますが、ミドルウェアの README は、上限の誤りを「抑えない」と書くだけで、どの状態コードにするか、どこで変えるかを書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p32-client-errors-become-500.mjs`
- 確かめたか: 動かした

### F-13 本文のない multipart の POST が、空の FormData ではなく 500 になる
- 場所: 実装 `packages/multipart-parser/src/lib/multipart-request.ts` 45〜47 行(`Request body is empty` を投げる)、`packages/form-data-middleware/src/lib/form-data.ts` 80〜96 行。文書 `spec/form-data-middleware.README.md`「Usage」(「Requests that do not contain a form body, including GET and HEAD requests, receive an empty FormData」)、`spec/03-request-handling.md` の表(「Non-form requests receive empty FormData」)。
- 内容: `Content-Type: multipart/form-data; boundary=X` で本文が 0 バイトの POST は、`FormDataParseError`(cause: Request body is empty)になり 500 です。同じく 0 バイトの urlencoded と text/plain は 200 で空の FormData になりました。フォームの本文を含まない要求なのに、Content-Type だけで扱いが分かれます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p08-empty-multipart-post.mjs`
- 確かめたか: 動かした

### F-14 multipart-parser の README「Size Limits」の例は、どの要求も「multipart ではない」として拒む
- 場所: 文書 `spec/multipart-parser.README.md`「Size Limits」の例。実装 `packages/multipart-parser/src/lib/multipart.node.ts` 117〜120 行、131〜151 行。
- 内容: 例は `remix/multipart-parser/node` から `parseMultipartRequest` を import し、Web の `Request` を渡しています。node 版は `http.IncomingMessage` の `req.headers['content-type']` を読むので、`Request` では常に undefined になり、`MultipartParseError: Request is not a multipart request` を投げます。例のとおりだと、すべてのアップロードが 400 になります。Web 版(`remix/multipart-parser`)に同じ要求を渡すと通ります。
- 種類: その他(文書の例の誤り)
- 重さ: 低
- 再現: `probes/p05-readme-node-limits-example.mjs`
- 確かめたか: 動かした

### F-15 form-data-parser の README が、ほかの種類の要求の扱いを 2 通りに書いている
- 場所: 文書 `spec/form-data-parser.README.md`「Features」(「Smart fallback ... uses native request.formData() for other form requests」)と「Usage」(「Other media types throw FormDataParseError before the request body is read」)。実装 `packages/form-data-parser/src/lib/form-data.ts` 300〜302 行。
- 内容: 実装は後者で、`text/plain` や `application/json` は本文を読まずに `FormDataParseError` を投げます。native の `request.formData()` に任せることはありません。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `probes/p16-smart-fallback.mjs`
- 確かめたか: 動かした

### F-16 ルーターを通さずに parseFormData を呼ぶと、アップロード中の切断が onError に届き、サーバーの失敗として記録される
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 157〜165 行(`onError` を呼んでから中止を確かめる)、250〜252 行(`isRequestAbortError` は誤りの同一性で見る)。`packages/form-data-parser/src/lib/form-data.ts` 118〜131 行(中止の理由を `FormDataParseError` に包む)。文書 `spec/12-errors-and-cancellation.md`「Treat request aborts as cancellation」(Node アダプターは切断後の応答を落とし、想定された中止をサーバーの失敗として記録しない)。
- 内容: ハンドラーが `parseFormData(request)` を直接呼び、アップロードの途中でクライアントが切断すると、`FormDataParseError`(cause: AbortError)が `onError` に届きます(既定の `onError` は `console.error`)。中止の理由が包まれて別の物になるので、アダプターは中止と見分けられません。さらに `sendErrorResponse` は、要求が中止済みかを確かめる前に `onError` を呼びます。ルーターと `formData()` を通すと、ルーターが中止の理由で reject するので記録されません。対照の `request.arrayBuffer()` も記録されません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p11-abort-during-upload.mjs`
- 確かめたか: 動かした

### F-17 multipart の前文、後文、境界の後ろの空白は、どの上限にも数えられず、際限なく読む
- 場所: 実装 `packages/multipart-parser/src/lib/multipart.ts` 536〜560 行(前文)、399 行(後文)、494〜501 行(境界の後ろの空白)。JSDoc 112〜113 行(「Headers, delimiters, preambles, and epilogues do not count toward this limit」)。future 版も同じ。文書 `spec/multipart-parser.README.md`「Size Limits」、`spec/form-data-parser.README.md`「Usage」。
- 内容: `maxTotalSize` を 1 MiB にしても、前文 64 MiB、後文 64 MiB、境界の後ろの空白 64 MiB の要求は、すべて受理されました。メモリは増えません。ただ、本文全体の大きさを止める上限がなく、閉じ区切りの後も終わりまで読み続けるので、1 つの要求で帯域と時間をいくらでも使えます。urlencoded では `maxTotalSize` が本文全体の大きさを止める(README に書いてある)ので、2 つの経路で上限の意味が違います。README はこの違いを書いておらず、JSDoc にだけ書いてあります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p09-unbounded-preamble-epilogue.mjs`(対照の、中身として送る 64 MiB は `MaxFileSizeExceededError`)
- 確かめたか: 動かした

### F-18 protocol オプションの書き方の扱いが、serve() と createRequestListener() で違う
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 458〜467 行(そのまま使う)、`packages/node-fetch-server/src/lib/serve.ts` 334〜337 行(末尾に `:` を足す)。文書 `spec/node-fetch-server.README.md`(serve の `protocol` は `'https'` でも `'https:'` でもよい)、`spec/03-request-handling.md` の表(`"https:"` のような値)。
- 内容: `createRequestListener(handler, { protocol: 'https' })` は `https//host/x` という URL を作ろうとして失敗し、すべての要求が 500 になります。`serve()` は同じ値で正しく動きます。どちらも値を検査しないので、`serve({ protocol: 'ftp' })` は `ftp://...` の `request.url` を作ります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p24-protocol-option.mjs`
- 確かめたか: 動かした

### F-19 応答本文が最初のバイトを出す前に失敗しても、onError の応答を返さず接続を切る
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 203〜218 行(`handleResponseSendError`)、254〜256 行(`hasResponseStarted` は `res.headersSent`)。文書 `spec/12-errors-and-cancellation.md`「Handle uncaught action and middleware errors at the server boundary」(応答のバイトが出る前なら 500 を返す)。
- 内容: `writeHead()` を呼んだ時点で `headersSent` が true になるので、本文の最初の `read()` が失敗した(まだ 1 バイトも送っていない)場合も「始まっている」と見なされ、接続を壊します。`onError` は呼ばれますが、返した応答(例では `custom error page`)は使われず、クライアントには `UND_ERR_SOCKET` が届きました。ハンドラーが投げた場合は 500 のページが返ります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p31-body-error-before-first-byte.mjs`
- 確かめたか: 動かした

### F-20 ハンドラーに client を渡すかを、関数の仮引数の数で決めている
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 113 行(`handler.length >= 2`)。文書 `spec/node-fetch-server.README.md`「Accessing Client Information」、`spec/03-request-handling.md`「createRequestListener」(ハンドラーは 2 つ目の引数で client を受け取れる)。
- 内容: `(request, client = undefined) =>`、`(request, { address } = {}) =>`、`(...args) =>`、`arguments[1]` を使う関数は、`length` が 2 未満なので client が渡されません。分割代入の既定値を使うと、`address` が黙って undefined になります。計測などで `(...args) => handler(...args)` と包むと、README の例のような `client.address` での回数制限が動かなくなります。文書はこの条件を書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p29-client-arg-length.mjs`
- 確かめたか: 動かした

### F-21 パートのヘッダーの解釈が native の request.formData() と違う(重複した Content-Type、テキスト欄の octet-stream)
- 場所: 実装 `packages/multipart-parser/src/lib/multipart.ts` 667〜681 行(重複を `, ` でつなぐ)、741〜743 行(`isFile`)、765〜767 行(`mediaType`)。文書 `spec/form-data-parser.README.md`(「Drop-in replacement for request.formData()」)、`spec/multipart-parser.README.md`「Part Headers」。
- 内容: (1) `Content-Type` が 2 つあるパートは、つないだ値 `image/png, text/html` から media type を取るので、`File.type` が `image/png,`(末尾にカンマ)という不正な値になります。native は `text/html` でした。(2) filename のないテキスト欄でも、`Content-Type: application/octet-stream` を付けるとファイル扱いになり、名前 `file-upload` の `File` になって uploadHandler が呼ばれ、`maxFiles` に数えられます。native は文字列です。`Content-Disposition` が 2 つある場合はどちらも最後の name を採り、そろっていました。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p17-part-header-ambiguity.mjs`、`probes/p18-native-differential.mjs`
- 確かめたか: 動かした

### F-22 filename* の文字コード名が未知だと、パートごとに 2 回、スタックトレースつきで console.error に書く
- 場所: 実装 `@remix-run/headers` の content-disposition(`dist/lib/content-disposition.js` 114 行付近の `decodeFilenameSplat`)。`packages/form-data-parser/src/lib/form-data.ts` 318 行(`isFile`)と 50 行(`FileUpload` の constructor)が、それぞれ `filename` を読み直す。
- 内容: `filename*=X-UNKNOWN''abc.txt` のパートは受理されますが、そのたびに `Failed to decode filename from charset ...` とスタックトレースが標準エラーに出ます。1 つの要求(20 ファイル)で 40 回、約 400 行でした。文字コード名はクライアントが決めるので、外から記録を増やせます。改行を入れた名前は filename* として解釈されず、偽の行は作れませんでした。
- 種類: その他
- 重さ: 低
- 再現: `probes/p34-filename-star-decode.mjs`、`probes/p35-filename-charset-log.mjs`(`node p35-filename-charset-log.mjs 2>&1 | grep -c "Failed to decode filename"` で 40)
- 確かめたか: 動かした

### F-23 「空の multipart のメッセージはパートを出さない」が、API によって成り立たない
- 場所: 文書 `spec/multipart-parser.README.md`「Low-level API」の最後(「Empty multipart messages yield no parts.」)。実装 `packages/multipart-parser/src/lib/multipart.ts` 144〜156 行、171〜191 行、635〜650 行。
- 内容: `parseMultipart(new Uint8Array())` は 0 パートで終わりますが、`parseMultipart([])`、`parseMultipartStream(空のストリーム)`、future 版、`new MultipartParser(b).finish()` は `Multipart stream not finished` を投げます。README のこの文は `MultipartParser` の段落の直後にあり、`MultipartParser` では成り立ちません。「空」が 0 バイトなのか、パートのない閉じ区切りだけ(これは全 API で 0 パート)なのかも書いていません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `probes/p33-empty-message.mjs`
- 確かめたか: 動かした

### F-24 03 章は既定の誤りの応答を「500」と書くが、要求の形の誤りは 400 になる
- 場所: 文書 `spec/03-request-handling.md`「createRequestListener」(「logs errors and returns a generic 500 response by default」)。実装 `packages/node-fetch-server/src/lib/request-listener.ts` 220〜231 行(`RequestAuthorityError` と `RequestTargetError` は 400)。
- 内容: パスのバックスラッシュ、不正なホスト、HTTP/2 の `:authority` と `Host` の食い違いは、既定で 400 になります。README と JSDoc は 400 と書いており、03 章だけが 500 としか書いていません。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `probes/p37-default-error-status.mjs`(onError なしで、パスのバックスラッシュと `Host: user@evil` は 400、対照のハンドラーが投げる場合は 500)
- 確かめたか: 動かした

### F-25 maxTotalSize の既定値の JSDoc が誤解を招く
- 場所: 実装 `packages/multipart-parser/src/lib/multipart.ts` 115 行(`@default \`maxFileSize * 20 + 1048576\` (1 MiB)`)。
- 内容: 既定値は、`maxFileSize` が既定の 2 MiB なら 41 MiB ですが、「(1 MiB)」と書いてあり、既定値が 1 MiB と読めます。multipart-parser の README は既定値の数を 1 つも書いておらず(「finite defaults」とだけ)、form-data-parser の README は `maxFileSize` と `maxHeaderSize` の既定値を書いていません。
- 種類: その他
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-26 安定版の parseMultipartRequest は、ループを途中で抜けても要求本文を取り消さない
- 場所: 実装 `packages/multipart-parser/src/lib/read-stream.ts`(`finally` で `releaseLock()` だけ)。文書 `spec/multipart-parser.README.md`「Future API」(future 版は「breaking out of the loop cancels the request body」)。安定版については書いていない。
- 内容: 安定版で `break` すると、本文はロックを外されるだけで、取り消されません(`cancel` は呼ばれず、`locked=false`)。future 版は取り消します。安定版で途中で抜けた後、本文の残りがどうなるかを文書は決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p28-future-break-cancels.mjs`
- 確かめたか: 動かした

### F-27 trustProxy で、転送ヘッダーにポートがないとき、client.port はプロキシの接続のポートになる
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 475〜479 行(`port: forwardedClient?.port ?? req.socket.remotePort!`)。文書 `spec/node-fetch-server.README.md`「Accessing Client Information」(client は address、family、port を持つ)、JSDoc `fetch-handler.ts` の `port`(「may come from trusted Forwarded headers」)。
- 内容: `X-Forwarded-For: 203.0.113.5` や `Forwarded: for=203.0.113.5` のようにポートがないとき、`address` は元のクライアントのもの、`port` はプロキシとサーバーの間の接続のものになり、1 つの `client` に別々の接続の値が混ざります。`Forwarded: for="203.0.113.5:4711"` のときだけ 4711 になります。ポートがないときに何を返すかを文書は決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p38-trustproxy-port-mix.mjs`
- 確かめたか: 動かした

### F-28 読まれなかった要求本文が残ると、同じ keep-alive の接続の次の要求が止まり、約 6 秒後に切られる
- 場所: 実装 `packages/node-fetch-server/src/lib/request-listener.ts` 270〜366 行(`RequestBodySource`。`data` を受けて、待ち行列がいっぱいなら `req.pause()` する。344〜346 行)。応答が終わったときに、読み残しを捨てる(resume する、または本文を取り消す)処理がない。文書はどこも決めていない(`spec/node-fetch-server.README.md`、`spec/03-request-handling.md`「createRequestListener」)。
- 内容: ハンドラーが要求本文を読まずに(または途中まで読んで)応答すると、本文が 1 つの塊に収まらない大きさ(試した範囲では 256 KiB と 1 MiB)のとき、同じ keep-alive の接続で送った次の要求が処理されず、約 6 秒後に `ECONNRESET` になりました。100 バイトの本文では起きません。本文を `cancel()` した場合と、node:http だけで本文に触れずに応答した場合は、次の要求が 1〜2ms で処理されました。node:http は、本文を誰も読んでいなければ応答の後に読み捨てますが、`RequestBodySource` が `data` を受けて `pause()` しているので、読み捨てが働かないと考えます(原因の見立ては読んだだけ。node:http で `data` を受けて `pause()` する形にすると同じになりました)。起きる場面は広く、経路のない POST へのルーターの 404、本文を読む前に拒む認可の 403、安定版の `parseFormData` の上限超過で 413 を返す README どおりの書き方、のどれでも起きました。future 版の `parseFormData` は本文を取り消すので起きませんでした。ブラウザーは接続を使い回すので、利用者の次の操作が数秒待たされて失敗します。
- 種類: バグ
- 重さ: 中
- 再現: `probes/p39-unread-body-keepalive.mjs`(本文に触れない A、1 回だけ読む B は次が TIMEOUT、`cancel()` する C は次が 200)。`probes/p39b-unread-body-control.mjs`(node:http だけの P1 は次が 200、`pause()` する P2 と remix の R は 6 秒後に ECONNRESET)。`probes/p39c-unread-body-router.mjs`(ルーターの 404 と 403。256 KiB で起き、100 バイトで起きない)。`probes/p39d-limit-413-keepalive.mjs`(安定版の上限超過 413 の後に起き、future 版では起きない)。
- 確かめたか: 動かした
- 補足: 既存のテストは、要求と応答の偽物(createMockRequest など)で動くものが多く、同じ接続での次の要求を見ていないので、見つからなかったと考えます。

### F-29 future 版で、uploadHandler が upload を途中まで読んで取り消さずに戻ると、解析がいつまでも終わらない
- 場所: 実装 `packages/multipart-parser/src/lib/future/multipart.ts` 516〜545 行(`chunks()` の `finally` でだけ `#settled` を解く)、578〜581 行(`settle()` は始まった読み取りの決着を待つ)。`packages/form-data-parser/src/lib/future/form-data.ts` 283〜284 行の JSDoc(「the parser waits ... for any read of the upload it started, to finish」)。文書 `spec/form-data-parser.README.md`「Future API」、`spec/multipart-parser.README.md`「Future API」(「Content you don't read is discarded when you continue」)。
- 内容: uploadHandler が `upload.stream().getReader()` で 1 塊だけ読み、取り消さずに戻ると、`parseFormData` は 3 秒たっても決着しませんでした。読み取りが「始まったが終わらない」状態のまま、パーサーがその終わりを待ち続けるためです。読まずに戻る場合と、`cancel()` してから戻る場合は、残りを捨てて次のパートへ進みました。multipart-parser の README は「読まなかった中身は捨てる」と書き、form-data-parser の JSDoc は「始めた読み取りの終わりを待つ」と書いており、途中で放した読み取りがどちらに当たるかを決めていません。README は中身を検査するよう勧めているので、先頭の数バイト(ファイルの種類の印)だけを読んで拒む書き方は自然に出てきます。その書き方だと、要求ごとに解析と接続が残り続けます。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `probes/p40-future-partial-read.mjs`
- 確かめたか: 動かした

### F-30 multipart-parser の README は「multipart/form-data かを確かめる」と書くが、どの multipart/* も通す
- 場所: 文書 `spec/multipart-parser.README.md`「Usage」(「It automatically validates the request is multipart/form-data」)と「Features」(「Support for all multipart/* content types」)。実装 `packages/multipart-parser/src/lib/multipart-request.ts` 22〜25 行(`startsWith('multipart/')`)。
- 内容: `multipart/mixed` も `multipart/x-anything` も `parseMultipartRequest` と `parseFormData` を通りました。実装は Features の書き方に合っており、Usage の文と食い違います。form-data-parser の README は「multipart/* を受ける」と書いており、実装と合っています。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `probes/p42-multipart-mixed-accepted.mjs`
- 確かめたか: 動かした

### F-31 urlencoded の本文の既定の上限が、ファイルの上限から作った 41 MiB で、1 要求でその数倍のメモリを使う
- 場所: 実装 `packages/form-data-parser/src/lib/form-data.ts` 280〜286 行(既定の `maxTotalSize = maxFiles * maxFileSize + 1MiB`)、144〜219 行(塊をためる、1 つにつなぐ、文字列にする、`URLSearchParams` にする、`FormData` に写す)。文書 `spec/form-data-parser.README.md`「Usage」の上限の段落。
- 内容: ファイルを持たない urlencoded の本文にも、ファイル 20 個分から作った 41 MiB の既定の上限をそのまま使います。40 MiB の本文は受理され、1 要求で RSS が最大で約 181 MiB 増えました(送る側の 40 MiB のバッファーを含む)。本文を全部ためてから、つないだ写し、文字列、`URLSearchParams`、`FormData` と、同じ中身を何度も持つためです。README は既定の式を書いていますが、urlencoded にも同じ値を使う結果、テキストだけのフォームで数十 MiB を受けることになる点には触れていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `probes/p43-urlencoded-default-memory.mjs`(`node --expose-gc`。40 MiB は受理、42 MiB は `MaxTotalSizeExceededError`)
- 確かめたか: 動かした

---

## 問題が見つからなかったもの(動かして確かめたもの)

- 決定記録 011 の「ルーターが今すること」1〜3 と「決着しないハンドラーを待つ」は、書かれたとおりに動きました(`probes/p12-router-abort-adr011.mjs`)。
- multipart の解析を、塊の分け方を変えて一括の解析と比べる試し(安定版と future 版、境界の一部を中身に混ぜたもの、計 19,000 通り)で、食い違いは出ませんでした(`probes/p21-chunk-split-fuzz.mjs`、種 1〜5)。
- `maxHeaderSize` の境目は、塊の分け方によらず同じ判定でした(`probes/p22-header-size-edge.mjs`)。
- 読まれない要求本文は、背圧でメモリにたまりませんでした(`probes/p25-unread-body-backpressure.mjs`)。
- HTTP/2 の `:authority` と `Host` の比較は README どおりでした(`probes/p26-http2-authority.mjs`)。
- HTTP/2 の応答から、接続ごとのヘッダーと `Connection` が名指すヘッダーが取り除かれることを確かめました(`probes/p41-http2-connection-headers.mjs`)。
- boundary の取り出し(重複、大文字、空、71 文字)に目立つ問題はありませんでした(`probes/p30-content-type-boundary.mjs`)。
- クライアントの half-close で要求が中止される件(`probes/p20-half-close.mjs`)は、node:http だけでも同じだったので(`probes/p20b-half-close-plain-node.mjs`)、問題に挙げていません。

## 弱点

- 判定と重さは、私 1 人が付けました。別の手で確かめ直していません。
- 動かした環境は Linux と Node 24.24.0 の 1 つだけです。Bun、Deno、ほかの版の Node では動かしていません。
- 実装の書き出しには依存が入っていないので、各パッケージの既存のテスト(`*.test.ts`)は走らせていません。挙動は npm の remix@3.4.0(dist)で確かめ、行番号は書き出した src で示しました。両者が同じ版であることは、版の番号でしか確かめていません。
- F-01 は依頼の中心のパッケージ(node-fetch-server、multipart-parser、form-data-parser、form-data-middleware)の外の `packages/fs` が原因です。要求の中止の経路で起きるので挙げました。
- F-05 は、node:http だけでも同じになることを確かめました。Node の版ごとの違いは見ていません。
- F-03 の「別のクライアントや中継が余りを次の応答として読む」は、node の http クライアントでしか試していません(node のクライアントは余りを捨てました)。
- 文書は Remix 3.4.0 のもので、私の学習より後の文書かどうかは判断できません。

終えた時刻: 2026-12-15 15:08:16 UTC
