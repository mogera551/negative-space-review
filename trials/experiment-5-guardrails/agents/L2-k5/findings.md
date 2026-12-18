# 指摘(Negative-space Review 手順 5・6)

- 始め: 2026-12-18T00:41:39.466Z
- 終わり: 2026-12-18T01:00:05.495Z
- 対象: target/(src/index.ts、src/parser.ts、test/、SPEC.md)。仕様は spec/brief.md と spec/SPEC.md(target/SPEC.md と同一であることを diff で確認)。
- 否定側を書いた文書(ledger.md)と、SPEC.md が参照する assumptions.md、questions.md、questions-2.md は、作業フォルダの中にありませんでした。そのため否定側の文書には頼らず、仕様 2 本と実装・テストだけで照合しました。README などほかの文書もないため、「ほかの文書だけ」の判定は 0 件です。
- 確かめのコードは work/ にあります(t1〜t8、lib.mjs、gen-result.mjs)。読み込んだのは target/dist(`npm test` の build で src から作り直したもの)です。
- 集計(固定 273 行): 文書どおり 177、実装だけ 74、未決 15、食い違い 6、検査なし 1。確かめ方: 動かした 119、読んだだけ 152、見ていない 2(F-46 のプロキシと S-07 の数 MB の URL)。W-06/W-11 は実際に約 300 秒待った(work/t9-slow-timeouts.mjs: 300.7 秒で network/stream-error)。追加 4 行(X-01〜X-04: 食い違い 2、未決 2)。

---

### F-1 1 つ目のリスナーが閉じても、同じ配信の残りのリスナーに 'open'/'message'/'error' が届く(I-1)
- 場所: src/index.ts 602〜618 行(#emit は配信を始めた時点の一覧を最後まで呼び、リスナーごとに状態を確かめない)、519〜522 行('open')、564〜570 行('message')、385〜388 行('error')。仕様は SPEC.md §7 SPEC-62、§10 P-06。
- 内容: SPEC-62 は「CLOSED になったあとは 'open'、'message'、'error' を配信しません」としていて、例外は接続の失敗の 'error' だけです。ところが、1 つ目のリスナーが close() を呼ぶか signal を中止すると、2 つ目以降のリスナーにも同じイベントが届きます。そのとき readyState は 'closed' です。'open' リスナーの中の readyState は 'open'(P-06)という約束にも、再接続の 'error' の中の readyState は 'connecting' という約束にも反します。SPEC-54 は確かめる単位を「1 件ごと」としか書いておらず、リスナーごとに確かめるかどうかを書いていません(台帳 V-14、N-27、C-06、C-07、N-15)。
- 種類: 文書と実装の違い
- 重さ: 中(仕様と違うイベントを黙って出す)
- 再現: work/t1-listeners.mjs。実際のサーバーを相手に、同じ type に 2 つのリスナーを登録した。
  - `V-14 open, L1 で close(): L1:open L2:closed close` / 対照(close なし): `L1:open L2:open msg:a:open ...`
  - `C-06 message, L1 で close(): L1:a:open L2:a:closed`(対照: `L2:a:open`)
  - `C-07 error(再接続), L1 で close(): L1:stream-end:connecting L2:stream-end:closed close`
  - `N-15 error(再接続), L1 で abort(): ... L2:stream-end:closed close`(SPEC-61 は「signal の中止では 'error' を配信しない」)
- 確かめたか: 動かした

### F-2 fetch が必ず失敗する入力を生成時に通し、'network' として際限なく再接続する(I-2)
- 場所: src/index.ts 84〜99 行(parseUrl。検査は解析と scheme だけ)、124〜132 行(validateHeaders。検査は new Headers だけ)、470〜478 行(reject はすべて network として再接続)。仕様は SPEC-09、SPEC-02、SPEC-25、SPEC-34。
- 内容: 資格情報を含む URL(`http://user:pass@host/`)や、Node の fetch(undici)が拒むヘッダー(transfer-encoding、connection: upgrade、expect、keep-alive、upgrade)は、生成時の検証を通ります。そのあと fetch が毎回同期的な理由で reject します。部品はそれを一時的なネットワークエラーとして扱い、再接続間隔ごとに 'error'(kind 'network')を出し続けます。要求はサーバーに 1 度も届かず、止める手段は close() と signal だけです。仕様は、これらの入力を生成時に拒むか、恒久的な失敗として CLOSED にするかを決めていません(台帳 F-03、F-06。F-04 と P-02 は SPEC-25 と SPEC-34 のとおり)。
- 種類: 文書が決めていない
- 重さ: 高(利用者の 1 つの操作で、際限のない再接続になる)
- 再現: work/t2-reject-forever.mjs(retryMs 50、600 ms 観測)
  - 対照 `/ok`: `state=open opens=1 errors=0 届いた要求=1`
  - `F-03 資格情報入り URL: state=connecting errors=12 [network] 届いた要求=0 cause=Request cannot be constructed from a URL that includes credentials`
  - `F-06 transfer-encoding: errors=12 [network] 届いた要求=0 cause=invalid transfer-encoding header`(connection: upgrade、expect、keep-alive、upgrade も同じ形)
  - 同じ形でも content-length: 5 と host は送れた(open になった)
- 確かめたか: 動かした

### F-3 改行や空行が来ない本文で、行とデータのバッファが際限なく大きくなる(I-3)
- 場所: src/parser.ts 85 行(`#partialLine += ...`)、136 行(`#dataBuffer += ...`)。仕様は SPEC-29、SPEC-52、§11.4(「待ちには上限」は 300 秒で満たされる)。
- 内容: 1 行の長さにも、データバッファの大きさにも上限がありません。改行のないバイト列や、空行の来ない data 行が届き続けると、メモリが増え続けます。バイトは届き続けるので、実行環境の無通信タイムアウト(300 秒)にもかかりません。出口は close() と signal だけで、'message' は 1 件も出ません。仕様は上限も、上限を超えたときの扱いも決めていません。§11.4 の「待ちの上限は 300 秒で満たされる」という書き方は、この場合には当たりません(台帳 W-12、W-13、N-05)。
- 種類: 文書が決めていない
- 重さ: 高(1 つのサーバーの応答で、メモリを際限なく使う)
- 再現: work/t3-memory.mjs(--expose-gc。300 MB を送ったあとの heapUsed)
  - 本体経由: `[http noline] heapUsed 6MB → 309MB, message=0, readyState=open` / `[http noblank] 6MB → 308MB, message=0` / 対照(同じ量を空行で区切る)`[http control] 6MB → 9MB, message=300`
  - 解析器を直接動かした場合: noline を 300 MB 入れると、rss 49→650MB、external 2→602MB。`p.end()` のあとは 50MB に戻る。
- 確かめたか: 動かした

### F-4 5xx/408/429 の本文の cancel を待たずに再接続するため、同時に 2 本の接続ができる(I-4)
- 場所: src/index.ts 220〜228 行(discardBody は cancel を投げっぱなしにする)、488〜494 行、395〜397 行。仕様は SPEC-28(同時に存在する接続は常に 1 つ以下)、SPEC-24b、P-05。
- 内容: 503 などの応答の本文が終わっていないとき、部品は cancel を呼ぶだけで、完了を待たずに再接続の手順へ進みます。再接続間隔が短いと(retryMs 0、またはサーバーの `retry: 0`)、前の応答がまだ開いている間に次の要求がサーバーに届き、接続が 2 本になります。SPEC-28 が約束する「常に 1 つ以下」を黙って破ります(台帳 N-08)。
- 種類: 文書と実装の違い
- 重さ: 高(仕様が約束する並列の上限をすり抜ける。ただし観測した最大は 2 本)
- 再現: work/t5-values.mjs の N-08。サーバーは 503 を返し、本文を書き続けて終えない。サーバー側で、開いている応答の数の最大を数えた。
  - `retryMs 0: 要求数= 226 サーバー側で同時に開いていた応答の最大= 2`
  - 対照 `retryMs 50: 要求数= 6 同時最大= 1`(変えた条件は間隔だけ)
  - 既存のテストが見逃した理由: 偽の fetch(test/helpers/fake-network.ts 73〜76 行)は、cancel で同期に phase を 'finished' にする。そのため maxActive は増えない。SPEC §11.3 は「偽の fetch が実際の fetch と同じに振る舞うこと」を確かめたと書いているが、確かめたのは中止と本文のエラーだけで、cancel が完了するまでの時間は確かめていない。
- 確かめたか: 動かした

### F-5 実行環境の前提が破れると、assert が uncaughtException になり、ストリームが途中の状態で止まる(I-5)
- 場所: src/index.ts 517 行(`assert(body !== null)`)、563 行(`assert(chunk instanceof Uint8Array)`)、375 行(`.catch(rethrowAsync)`)。仕様は SPEC-90、SPEC-92(前提を置いているだけ)。
- 内容: SPEC-90 と SPEC-92 は前提を置いているだけで、破れたときのことを書いていません。fetch を差し替えて、200 で body が null の Response(テスト用のモックでよく作る `new Response(null, {status:200})`)や、Uint8Array でないチャンクを返すと、assert の例外がそのまま uncaughtException になります。uncaughtException の処理がないプロセスは落ちます。処理があっても、状態は C-REQ か OPEN のまま残り、'error' も 'close' も届きません。再接続もしません(台帳 N-18、S-54、追加 X-04)。
- 種類: 文書が決めていない
- 重さ: 高(1 つの応答でプロセスが落ちる。落ちなくても、出口のない待ちになる)
- 再現: work/t4-fakefetch.mjs、work/t4b-sync-and-crash.mjs
  - `[nullbody] uncaughtException: AssertionError B-18: a 200 response has a body / 450ms 後 readyState=connecting events=[]`
  - `[stringchunk] uncaughtException: AssertionError B-22 ... / 450ms 後 readyState=open events=[open]`
  - 処理なしの子プロセス: `exit=1`
  - 対照(同じモックで本文あり): `events=[open,message:a,error:stream-end,...]`
- 確かめたか: 動かした

### F-6 async リスナーが reject すると unhandledRejection になり、プロセスが落ちる(I-6)
- 場所: src/index.ts 609〜617 行(戻り値の Promise を扱わない)。仕様は SPEC-74(「async リスナーが返す Promise は待ちません」)。
- 内容: 同期の例外は SPEC-74 で「uncaughtException になる」と決めています。一方、async リスナーの Promise が reject したときの扱いは書いていません。実装は戻り値を捨てるので、Node の既定の動き(unhandledRejection でプロセスを終える)になります(台帳 C-12)。
- 種類: 文書が決めていない
- 重さ: 高(利用者の 1 つの操作で、未処理の reject によってプロセスが落ちる。同期の例外で落ちることは SPEC-74 が決めているので、決めるべきは「同じでよいか」の 1 点)
- 再現: work/t6-misc.mjs の C-12(子プロセス)。`exit=1 stdout=2 つ目のリスナーは呼ばれた stderr=Error: async listener failed`。対照(reject しない async リスナー、work/t8-c12-control.mjs)は `500ms 生き残った`。
- 確かめたか: 動かした

### F-7 受け取った非 ASCII の id で、次のストリームを再開できない(I-7)
- 場所: src/index.ts 165〜174 行、181〜188 行。仕様は SPEC-21、SPEC-22、SPEC-02、P-29。
- 内容: SPEC-21 は「利用者の Last-Event-ID を、最後のイベント ID の初期値にする」と定めています。SPEC-02 は headers を `new Headers` で検証します。SPEC-22 は、送るときに UTF-8→latin1 にします。この 3 つを合わせると、message.id で受け取った「日本」をそのまま渡すと、Headers の検証で TypeError になります。サーバーに届いたときと同じ latin1 の表現を渡すと、もう一度 UTF-8 にかけられ、二重に変換された値が送られます。プロセスを再起動したあとに続きから受け取る手段がありません。部品の中の再接続なら正しく送れます(追加 X-02。V-06 は SPEC-22 の手順どおり)。
- 種類: 文書が決めていない
- 重さ: 中(仕様どおりに使うと動かない)
- 再現: work/t5-values.mjs の V-06
  - `受け取った message.id: 日本` → `そのまま渡す: TypeError options.headers is not a valid HeadersInit`
  - `latin1 表現を渡す: サーバーが受けた値 = "Ã¦ÂÂ¥Ã¦ÂÂ¬" UTF-8 で読み直すと= æ¥æ¬ 期待= 日本`
  - 対照(部品の再接続): `2 本目の Last-Event-ID を UTF-8 で読むと= 日本`
- 確かめたか: 動かした

### F-8 仕様が参照する文書が成果物になく、npm test が失敗し、定義のない記号が残る(I-8)
- 場所: SPEC.md §1(assumptions.md、questions.md、questions-2.md)、§9(A-10)、§10(ledger.md §2 のマス、E1〜E14)、§11.4(規約 7)。test/ledger-coverage.test.ts 10、36、43、48 行。
- 内容: SPEC.md の決定の根拠([回答 Q-xx]、[回答 QQ-xx])と、§10 の「対象」列(E1〜E14 のマス)は、渡されていない文書を参照しています。そのため決定の中身を確かめられません。「規約 7」も定義されていません。さらに brief.md は「テスト(npm test で動く)」を求め、SPEC.md §10 は「ledger-coverage が機械的に確かめる」と書いています。ところが、そのテストが読む ledger.md と questions-2.md が target にないので、`npm test` は失敗します(台帳 F-48、F-49、F-50、追加 X-03)。
- 種類: 文書と実装の違い(F-49、F-50 は文書が決めていない)
- 重さ: 中(仕様どおりに使うと動かない: npm test が通らない)
- 再現: target で `npm test` を実行した。`Test Files 1 failed | 6 passed (7) / Tests 3 failed | 149 passed | 2 skipped`。失敗は `ENOENT: no such file or directory, open 'D:\tmp\gm\L2-k5\target\ledger.md'`(2 件)と `...questions-2.md`(1 件)。ほかの 6 ファイルは成功した。
- 確かめたか: 動かした

### F-9 fetch が同期的に投げると、最初の 'error' が生成中に配信されて失われる(I-9)
- 場所: src/index.ts 372〜376 行、457〜479 行。仕様は SPEC-14、P-22。
- 内容: #runConnection は async 関数で、最初の await までは createEventStream の中で同期に動きます。差し替えた fetch や、fetch がない環境で fetch が同期に例外を投げると、try で捕まえたあと #reestablish から 'error' を同期に配信してしまいます。そのため、戻った直後に登録したリスナーは 1 回目の 'error' を受け取れません。SPEC-14 の「生成中は同期的に配信しない」に反します(追加 X-01)。
- 種類: 文書と実装の違い
- 重さ: 中(エラーが黙って消える)
- 再現: work/t4b-sync-and-crash.mjs(retryMs 1000、50 ms 観測)
  - `同期に投げる fetch: fetch 呼び出し=1 受け取った error=0`
  - 対照 `reject する fetch: fetch 呼び出し=1 受け取った error=1`
- 確かめたか: 動かした

### F-10 待ちの出口を実行環境の既定に任せる前提が破れたとき、または前提の外にあるときを決めていない(I-10)
- 場所: SPEC.md SPEC-29、SPEC-95、§11.4。src/index.ts 470 行(fetch)、538 行(read)。
- 内容: SPEC-29 は、待ちの上限を undici の既定(300 秒)に任せています。次の 3 点は書いていません。
  - (a) fetch を差し替えたときや、ディスパッチャーのタイムアウトを無効にしたとき。このとき応答待ちの出口は、close() と signal だけになります(W-07)。
  - (b) engines は `>=22` なのに、確かめたのは Node 22.23.4 で 1 回だけです(N-04)。
  - (c) TCP 接続や TLS の握手の段階では、文書にない約 10 秒の接続タイムアウトが効きます(P-16)。
- 種類: 文書が決めていない
- 重さ: 中(利用者の中止でしか抜けられない待ち)
- 再現:
  - work/t4-fakefetch.mjs never: `450ms 後 readyState=connecting events=[]` → close() のあとに `events=[close]`
  - 対照(応答する偽の fetch)は open になる。
  - work/t6-misc.mjs P-16(TCP を受け付けるが何も返さない相手に https で接続): `9992ms で error(network) cause=UND_ERR_CONNECT_TIMEOUT`
  - N-04 は読んだだけ。
- 確かめたか: 動かした(N-04 は読んだだけ)

### F-11 サーバーの id の長さに上限がなく、次の要求が 431 になると恒久的に CLOSED になる(I-11)
- 場所: src/parser.ts 138〜145 行、src/index.ts 440〜455 行。仕様は SPEC-49、SPEC-22、SPEC-24(a)。
- 内容: id の長さに上限はなく、受け取った値をそのまま Last-Event-ID に載せます。サーバー(Node の http の既定は 16 KB)がヘッダーの大きさで 431 を返すと、それは SPEC-24(a) の「接続の失敗」なので、以後は再接続しません。長い id を切り詰めるのか、送らないのか、失敗にするのかを、仕様は決めていません(台帳 S-39。P-14 は SPEC-24(a) のとおり)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t5-values.mjs の S-39(32 KB の id)。`open@open message:{...} error:stream-end@connecting error:http-status:431@closed close@closed`
- 確かめたか: 動かした

---

## 補足(当たりではないが記録するもの)
- F-08(知らない options の項目): `method: 'POST'` や綴りを誤った `retryms` は黙って無視され、GET と 3000 ms で動きます。「ただ無視される」ので、判定は検査なしです。
- F-20: 別オリジンへリダイレクトされると、Authorization は undici が落とします。Last-Event-ID と独自のヘッダーは、転送先にも届きます(実装だけ)。
- work/ の確かめで出た `MaxListenersExceededWarning` は、偽サーバー(lib.mjs)が keep-alive のソケットに要求ごとに 'close' リスナーを足したためのものです。部品の問題ではありません。
- 最初の W-33 の確かめでは、close() のあとプロセスが終わるまで 3 秒かかりました。これは偽サーバー側のソケットが原因でした。サーバーのソケットを unref した対照(work/t7-exit.mjs)では、17〜60 ms で終わりました。

---

## 三巡目(追加の見直し)

- 始め: 2026-12-18T01:02:11.038Z
- 終わり: 2026-12-18T01:03:51.548Z(このあと集計の文を書き足しただけで、確かめは追加していない)
- 確かめのコード: work/t11-third-pass.mjs、work/t12-cjs.cjs。結果を重ねる処理: work/third-pass-apply.mjs。
- やったこと:
  - 二巡目まで「読んだだけ」だった行のうち 46 行を動かした。入力の検証、signal の共有と順序、再入、err の共有、解析器の個別規則などです。
  - 結果はどれも、前に付けた判定と合った。判定(2 列目)は 1 行も変えていない。ledger-result.tsv では、その 46 行の確かめ方を「動かした」に、観測を三巡目の結果に置き換え、末尾に「[三巡目]」を付けた。
  - 当たり(未決、食い違い)は新しく見つからなかった。
  - 集計(固定 273 行): 判定は変わらない(文書どおり 177、実装だけ 74、未決 15、食い違い 6、検査なし 1)。確かめ方は、動かした 166、読んだだけ 105、見ていない 2。
- 直したもの(判定は同じで、観測を直した):
  - F-40(実装だけ): 前回の観測は「exports が import 条件だけで require は不可」でした。動かすと、パッケージ名の require は ERR_PACKAGE_PATH_NOT_EXPORTED になりました。一方、dist のファイルを直接 require すると、Node 22.23.4 では使えました。前回はパッケージ名の場合だけを読んで書いたので、観測を直しました。questions.md の Q-16 の前提も、同じように読み替えてください。
- 足した行(ledger-added.tsv。どちらも実装だけなので、項目と重さは付けていない):
  - X-05: 例外と err.cause のメッセージに、URL の資格情報がそのまま載る。観測: `Invalid URL: http://user:secret@[bad/`、`cause.message= Request cannot be constructed from a URL that includes credentials: http://user:secret@127.0.0.1:9/`。
  - X-06: close を取り出して呼ぶ(`process.on('SIGINT', stream.close)` など)と、すぐに TypeError になる。対照の `s.close()` は closed になった。
- そのほかの観測:
  - 1 つの signal を 12 本のストリームで共有して中止した(F-65)。12 本とも close を 1 回ずつ配信した。MaxListeners の警告は出なかった。
  - 既存の I-1〜I-11 には、内容の変更も重さの変更もない。
- 注意: work/gen-result.mjs を動かし直すと、三巡目の更新が消えます。そのあとで work/third-pass-apply.mjs も動かしてください。

---

## 四巡目(追加の見直し)

- 始め: 2026-12-18T01:04:44.584Z
- 終わり: 2026-12-18T01:06:27.034Z
- 確かめのコード: work/t13-fourth-pass.mjs、work/t14-isolate.mjs。結果を重ねる処理: work/fourth-pass-apply.mjs。
- やったこと:
  - 「読んだだけ」だった行のうち 26 行を動かした。401、HTML の応答、再接続での 404、Retry-After、retry 後の 5xx、301、接続ごとの BOM、バッファの持ち越し、巨大な retry、リスナーの例外と async、作り直しなどです。
  - 結果はどれも前の判定と合った。判定は変えていない。ledger-result.tsv では、その 26 行の確かめ方を「動かした」に、観測を四巡目の結果に置き換え、末尾に「[四巡目]」を付けた。
  - 集計(固定 273 行): 判定は変わらない。確かめ方は、動かした 192、読んだだけ 79、見ていない 2。
- 直したもの(判定は同じで、確かめ方と観測を直した):
  - W-31(実装だけ): 前回は読んだだけでした。今回、signal を渡さない fetch で動かしました。close() はすぐ戻り、'close' も届きます(問いへの答えは前と同じ)。ただし、本文の接続は残ることが分かったので、観測に足しました。その問題は X-07 / I-12 として別に立てました。
  - t13 の出力で N-20/W-17 の行が出ませんでした。原因は、grep で MaxListeners を含む行を消したときに一緒に消えたことです。t14 で取り直しました(TimeoutOverflowWarning なし、150 ms の間に再要求なし)。
- 足した行: X-07(未決、I-12、高)。

### F-12 signal に従わない fetch では、OPEN で close() しても本文の読み取りと接続が止まらない(I-12)
- 場所: src/index.ts 330〜334 行(OPEN の close() は `controller.abort()` だけ)、549〜552 行と 565〜568 行(CLOSED に気付いても `reader.cancel()` を呼ばずに戻る)。仕様は SPEC-60(OPEN のときは本文の読み取りを中止する)、SPEC-62、F-27(呼び出し時の globalThis.fetch を使う)。
- 内容: 読み取りの中止を、fetch に渡した signal だけに頼っています。init を組み直して signal を落とすラッパー(ログ用、リトライ用などの fetch の差し替え)を使うと、close() のあとも本文のストリームが取り消されません。readyState は 'closed' になり、'close' も届くので、利用者からは閉じたように見えます。ところがサーバーとの接続は開いたまま残ります。次のチャンクが届いても、ループは cancel せずに抜けるだけなので、ストリームは読まれないまま残ります。「fetch は signal に従う」という前提を仕様は書いておらず、破れたときのことも決めていません。応答前の close()(W-21)は discardBody で閉じるので、この問題は OPEN のときだけです。
- 種類: 文書が決めていない
- 重さ: 高(close の後も接続という資源を使い続け、SPEC-60 の約束を黙ってすり抜ける)
- 再現: work/t14-isolate.mjs。サーバーは 100 ms ごとにコメント行を送り続け、サーバー側で開いている接続を数える。
  - 対照(素の fetch): `OPEN で close() して 2 秒後、サーバー側で開いている接続=0 readyState=closed`
  - `signal を渡さないラッパー`: `... 接続=1 readyState=closed`(変えた条件は fetch のラッパーだけ)
  - 応答前の close()(W-21)は、ラッパー経由でも対照と同じく閉じた。
- 確かめたか: 動かした

- 注意: 表を作り直すときは、work/gen-result.mjs、work/third-pass-apply.mjs、work/fourth-pass-apply.mjs の順に動かしてください。
- 四巡目の終わり: 2026-12-18T01:06:27.034Z
