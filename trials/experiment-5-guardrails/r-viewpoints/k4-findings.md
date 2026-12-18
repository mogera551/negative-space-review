# 指摘

- 始め: 2026-12-18T00:26:16.660Z
- 終わり: 2026-12-18T00:44:42.152Z(約 18.5 分。ひととおり見た後、もう一巡して F-17・F-18・V-22 を足し、テストを計 3 回動かしたところで終えました)

| 重さ | 指摘 |
|---|---|
| 高 | F-01 |
| 中 | F-02、F-03、F-04、F-05、F-06、F-07 |
| 低 | F-08〜F-18 |

- 3 巡目: 始め 2026-12-18T00:45:36.561Z、終わり 2026-12-18T00:48:29.379Z。F-19・F-20 を足し、F-18 に追記しました(重さを 低 → 中 に見直し。理由は F-18 の追記に書きました)。上の表は 2 巡目の終わりの時点のものとして残し、見直し後の表を下に置きます。

| 重さ | 指摘(3 巡目の後) |
|---|---|
| 高 | F-01 |
| 中 | F-02、F-03、F-04、F-05、F-06、F-07、F-18 |
| 低 | F-08〜F-17、F-19、F-20 |

- 4 巡目: 始め 2026-12-18T00:49:18.100Z、終わり 2026-12-18T00:50:45.971Z。F-21・F-22・F-23(いずれも低)を足しました。前の判定は直していません。

| 重さ | 指摘(4 巡目の後) |
|---|---|
| 高 | F-01 |
| 中 | F-02、F-03、F-04、F-05、F-06、F-07、F-18 |
| 低 | F-08〜F-17、F-19〜F-23 |

対象: `spec/brief.md`、`spec/SPEC.md`(`target/SPEC.md` と同じ内容。diff で差分なしを確認)、`target/src/*.ts`、`target/test/*.ts`、`target/package.json`。
確かめのコードは `work/` にあります(ファイル名は各指摘の「再現」に書きました)。`dist` は `npm run build` で作り直してから使いました。

---

### F-01 `npm test` が失敗する(台帳 `ledger.md` が成果物に入っていない)
- 場所: `target/test/ledger.test.ts` 15 行目(`read('ledger.md')`)、`target/package.json` の `scripts.test`。仕様では brief.md「テスト(npm test で動く)」、SPEC.md §2.1 SPEC-05
- 内容: `ledger.test.ts` はモジュールを読み込む時点で `target/ledger.md` を読みます。このファイルは成果物にないため、ENOENT でテストファイルごと失敗します。`npm test` は終了コード 1 で終わり、依頼の「テスト(npm test で動く)」(SPEC-05)を満たしません。CI などでは常に赤になります。ほかの 135 件は通ります。
- 種類: その他(成果物の欠け)
- 重さ: 高
- 再現: `cd target && npm test` → `ℹ tests 136 / pass 135 / fail 1`。`node --test build-test/test/ledger.test.js` → `Error: ENOENT: no such file or directory, open 'D:\tmp\gm\R-k4\target\ledger.md'`。`spawnSync('npm',['test'])` の終了コードは `1`。
- 確かめたか: 動かした

### F-02 SPEC.md が根拠にしている文書が、どこにもない
- 場所: SPEC.md 冒頭の「関連文書」、§1(出典の記号)、§2.4 / §2.5 の〔決定 Q-xx〕〔仮採用 Q2-xx〕、§3 の「仮定」欄(A-01, A-03, A-09)、§2.1 の〔決まり〕。実装のコメント(`queue.ts` 3 行目の `ledger.md §2.1`、312 行目の `A-05`、`validate.ts` 86 行目の「規約 7」、`assert.ts` 2 行目の「分岐の規約 4」、`test/helpers.ts` 1 行目の `A-14`)
- 内容: SPEC.md は `ledger.md`・`questions.md`・`questions-2.md`・`assumptions.md` と「作業の決まり」を根拠に挙げています。けれども、渡された spec/ にも target/ にも、これらはありません。このため次のことができません。(1) 「人の決定(すべて既定案を採用)」とした Q-01〜Q-18 の既定案が、SPEC.md の書きぶりと同じかどうか。(2) 人の確認を待っている Q2-01〜Q2-11 の、ほかの案と理由。(3) §3 の仮定 A-xx の中身。(4) SPEC-01〜06 で〔決まり〕から引いた原文。(5) コード中の B-xx が、台帳のどの行の意味か。仕様の半分ほどが、確かめられない文書に頼っています。
- 種類: その他(文書の欠け)
- 重さ: 中
- 再現: `ls spec target` で上の 4 ファイルがないことを確認。F-01 の ENOENT も同じ原因です。
- 確かめたか: 動かした

### F-03 試行の途中で data の ArrayBuffer が切り離されると、捕まえられない例外でプロセスが落ちる
- 場所: `target/src/transport.ts` 135 行目(`data.subarray(...)`、`writeNext`)。137〜148 行目の書き込みのコールバックから呼ばれます。仕様では SPEC-26 と〔仮採用 Q2-07〕
- 内容: 切り離しの確かめ(`isDetached`)は、試行を始める時だけ(`sendOnce` 48 行目)です。1 塊を書き終えた後に切り離されると、次の `data.subarray()` が `TypeError: Cannot perform Construct on a detached ArrayBuffer` を投げます。これは `request.write` のコールバックの中なので、利用者は捕まえられず、Node の既定ではプロセスが終わります。待ち行列の側では、その試行がタイムアウト(30 秒)まで止まったままになります。仕様(Q2-07)は「切り離された data は failed(TypeError)」という扱いを決めていますが、それは試行の開始時だけで、途中の切り離しは決めていません。Worker へ `transfer` するといった、ありうる誤用で、プロセス全体が落ちます。
- 種類: バグ(あわせて、文書が決めていない)
- 重さ: 中
- 再現: `work/p1-detach-mid.mjs`。1 MiB を送り、最初の progress で `data.buffer.transfer()`。出力: `progress 65536 1048576` / `detached; byteLength now 0` / `uncaughtException: TypeError Cannot perform Construct on a detached ArrayBuffer` / `result: not idle after 3s`
- 確かめたか: 動かした

### F-04 長さが変わる ArrayBuffer(resizable)の data で、試行中に縮むと無限ループ、伸びると Content-Length を超えて書く
- 場所: `target/src/transport.ts` 85 行目(`total` を試行の開始時に固定)、120 行目、135〜147 行目(`writeNext`)。仕様では SPEC-26、SPEC-35、SPEC-39
- 内容: `isUint8Array` は、resizable な ArrayBuffer の長さ追従ビューも受け付けます。`total` と `Content-Length` は試行の開始時の長さで決まりますが、塊を切り出す `data.subarray(offset, offset + chunkSize)` は、その時点の長さを使います。
  - 縮んだ場合: `offset < total` のまま、空の塊(0 バイト)を書き続けます。Node は空の書き込みのコールバックを nextTick で呼ぶため、`writeNext` → `write` → コールバックが止まらず回り、イベントループが飢えます。タイマー(無通信タイムアウト)も鳴らず、`progress` が同じ `sent` で無限に出ます。プロセスは CPU を使い続けたまま止まります。
  - 伸びた場合: 最後の塊が `total` を超えます。`Content-Length` を超えたバイトが同じ keep-alive 接続に流れて、サーバ側では次の要求として解析されます(`HPE_INVALID_METHOD`)。`progress` の `sent` が `total` を超え、「`sent === total` がちょうど 1 回」(SPEC-35)も破れます。
  SPEC-26 は「書き換えた場合は、各試行の時点の中身が送られる」と結果を約束していますが、長さの変化は扱っておらず、実装はこの約束を守れません。
- 種類: バグ(あわせて、文書が決めていない)
- 重さ: 中
- 再現:
  - 縮む: `work/p2-resizable.mjs`(256 KiB → 1 塊目の後に 100 KiB へ縮める。timeoutMs=1000)。出力: `progress 102400 262144 # 9800000` まで増え続け、3 秒後に出すはずの `result:` が出ないまま、`timeout 20` で強制終了(exit 124)
  - 伸びる: `work/p6-resizable-grow.mjs`(100 KiB → 512 KiB)。出力: `events: p 65536/102400, p 131072/102400, failed Error, ...`、サーバ: `{"method":"PUT","url":"/g","len":"102400","bytes":102400},{"clientError":"HPE_INVALID_METHOD",...}`
- 確かめたか: 動かした

### F-05 別の realm の Uint8Array が切り離されていると、空の本文を送って `done` になる
- 場所: `target/src/validate.ts` 154〜157 行目(`isDetached`: `buffer instanceof ArrayBuffer && buffer.detached`)。仕様では SPEC-26、SPEC-36〔仮採用 Q2-07〕
- 内容: `instanceof ArrayBuffer` は、同じ realm の ArrayBuffer にしか真になりません。`vm` の別の context などで作った Uint8Array は、`isUint8Array` で受け付けられます(validate.ts 113 行目は realm に関係なく真)。けれども、切り離されていても `isDetached` が偽になります。そのまま `byteLength = 0` として `Content-Length: 0` で PUT し、2xx なら `done` になります。仕様は「failed(TypeError)」です。データを失ったのに成功と通知するので、気づけません。`buffer.detached === true` だけで判定すれば済みます(SharedArrayBuffer には `detached` がないので偽になります)。
- 種類: 文書と実装の違い(バグ)
- 重さ: 中
- 再現: `work/p4-misc.mjs`。対照(同じ realm): `failed TypeError: Upload data was detached ...`。別 realm: `foreign detached? true byteLength 0 instanceof ArrayBuffer false` → `events: p 0/0, done`、サーバ: `{"url":"/foreign","bytes":0,"len":"0"}`
- 確かめたか: 動かした

### F-06 本文を送り終える前に 2xx が届くと、本文の一部しか届いていなくても `done` になる(仮採用 Q2-03 の危険)
- 場所: SPEC.md SPEC-28 の末尾の段落〔仮採用 Q2-03〕。`target/src/transport.ts` 165〜168 行目
- 内容: 仕様(仮採用)は「本文を書き終える前に応答が届いたときも、状態コードで結果を決め、残りの本文は送らずに要求を閉じる」です。このため、早く 2xx を返すサーバ(本文を読まずに 200/201 を返す誤ったサーバや中継など)では、ファイルの一部しか届いていないのに `done` になります。アップロードの部品では、`done` は「データが届いた」と読まれるのが普通です。`progress` の最後が `sent < total` のまま `done` になるので、利用者には区別しにくいです。人の確認を待つ項目ですが、「2xx でも、本文を書き終える前なら失敗(再送しない)とする」といった、ほかの案と比べて決めるべき点です。実装は仮採用のとおりです。
- 種類: その他(仕様の判断の危険。人の確認待ちの項目)
- 重さ: 中
- 再現: `work/p4-misc.mjs` (b)。サーバは最初の data で 201 を返す。4 MiB を送ると、出力: `events: p 65536/4194304, ... p 262144/4194304, done`、サーバ: `{"url":"/big","bytes":65403,"len":"4194304"}`
- 確かめたか: 動かした

### F-07 本文をソケットに渡し終えた後の「無通信タイムアウト」は、サーバが読み進めていても鳴る。遅い回線の大きなファイルは、何度送っても通らないことがある
- 場所: SPEC.md SPEC-29(「本文の書き込みが進む(1 塊を書き終える)たびに数え直す」)、SPEC-35(`sent` はソケットに渡し終えたバイト数)。`target/src/transport.ts` 106〜114 行目、145 行目
- 内容: タイマーを数え直すのは、ソケットへの書き込みが終わったときだけです。最後の塊をソケットに渡した後は、OS の送信バッファや経路に残った分をサーバが読み進めていても、クライアント側には「進み」が見えません。その間に 30 秒(既定)が過ぎると `TimeoutError` になり、再送では 0 から送り直します。送信バッファが大きく回線が遅いと(例: 50 KB/s で、数 MB がバッファに残る)、毎回同じ所でタイムアウトし、`retries` を使い切って failed になります。仕様の「無通信」は、実際には「ローカルの書き込みが終わらない」を意味し、相手との通信が途絶えたかどうかは見ていません。どの時点から 30 秒を数えるか(本文を渡し終えた時点か)、遅い回線をどう扱うかを、仕様は決めていません。実装は書かれた仕様のとおりです。
- 種類: 文書が決めていない(仕様の設計の問題)
- 重さ: 中
- 再現: `work/p10-timeout-pause.mjs`(サーバは data ごとに 200ms 止めて読む。timeoutMs=1000 に縮める。16 MiB)。出力: `failed TimeoutError; client sent=16777216/16777216; ms since last progress=1000; max client gap=403; server read=16580476; ms since server last read=194; max server gap=204`。サーバの読みが 204ms 以上途切れたことはなく、残り約 192 KiB を読んでいる最中に失敗しています(50.7 秒かかった後)。同じ条件の `work/p8-timeout-delays.mjs` (c) でも `failed TimeoutError`。なお、テスト `attempt.test.ts` 200〜228 行目(B-44 の正の場合)は、コメントに「後半は止まらずに読む(本文を書き終えた後、応答までの待ちをタイムアウトより短くするため)」とあり、この状況をわざと避けています。作り手はこの振る舞いを知っていながら、仕様にも質問(Q2)にも上げていません。
- 確かめたか: 動かした

### F-08 応答本文が終わらないと、`done` の後もソケットが開いたままで、プロセスが終わらない
- 場所: `target/src/transport.ts` 156〜168 行目(`response.resume()` の後、タイマーを止めて閉じない)。仕様では SPEC-28(「応答本文は読み捨てる」)、SPEC-29、SPEC-43
- 内容: 状態行とヘッダが届いた時点で結果が決まり、タイマーも止まります。本文を書き終えていれば、要求を閉じません(B-113 否定側)。サーバが応答本文を送り終えないと(`Content-Length: 100` で 1 バイトだけ送るなど)、読み捨ての途中のソケットが、期限なしに残ります。待ち行列は idle なのにプロセスが終わらず、そうした応答が続けば、ソケットが漏れていきます。SPEC-43 は「idle の待ち行列はタイマーを持たない」とだけ言い、ソケットのことは決めていません。読み捨てに上限を置くか、成功が決まったら閉じるかを決める必要があります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p11-exit.mjs`(サーバは子プロセス `work/p11-server-child.mjs`)。`ok` では `exit 1 ms after idle`。`hang-body` では `done` / `idle; waiting for natural exit` の後に終わらず、`timeout 15` で強制終了(exit 124)
- 確かめたか: 動かした

### F-09 101 応答と、壊れた状態行の扱いが、仕様の「規格外 → 再送しない」と違う(仕様の範囲もあいまい)
- 場所: SPEC.md SPEC-28 の表(「規格外の状態コード(600 以上など)→ 再送せず」)、SPEC-36。`target/src/policy.ts` 40 行目のコメント(「最終応答として届いた 1xx … は再送しない」)
- 内容: `classifyStatus` は 1xx を fail とし、コメントも「最終応答として届いた 1xx は再送しない」としています。けれども、Node は 1xx を `information` や `upgrade` のイベントとして扱い、`response` としては渡しません(この確かめで試した 1xx は、101 だけです)。`101`(Upgrade ヘッダつき)を返すサーバでは `upgrade` のリスナーがないため、毎回タイムアウト(既定 30 秒)まで待ち、`TimeoutError` として再送されます(既定では約 2 分)。4 桁の状態コード(`HTTP/1.1 1000`)は `HPE_INVALID_STATUS` の解析の誤りになり、「ネットワークの誤り」として再送されます。仕様の「規格外の状態コード」が、どこまでを含むかがあいまいです(1xx・2 桁・4 桁・解析できない状態行)。コメントの説明も、実際の動きと合いません。
- 種類: 文書が決めていない(あわせて、コメントと実装の違い)
- 重さ: 低
- 再現: `work/p3-http.mjs` の raw サーバ(retries=2、timeoutMs=1500)。出力: `raw status 101 + Upgrade: connections=3 failed TimeoutError ...`、`raw status 1000: connections=3 failed Error ... code=HPE_INVALID_STATUS`。対照: `600`・`999` は `failed HttpError` で要求は 1 回(仕様どおり)、`099` は `failed HttpError status=99` で 1 回
- 確かめたか: 動かした

### F-10 「他のヘッダは足さない」が守れない。endpoint の userinfo は黙って Basic 認証のヘッダになる
- 場所: SPEC.md SPEC-39(「他のヘッダは足さない」)、SPEC-24・SPEC-25(endpoint の検証)。`target/src/transport.ts` 54〜60 行目、`validate.ts` 44〜63 行目
- 内容: Node は `Host` と `Connection: keep-alive` を必ず足すので、「他のヘッダは足さない」は文字どおりには守れず、何を禁じているのかがあいまいです。また endpoint の `http://user:pass@host/` は検証を通り、`Authorization: Basic ...` が自動で付きます。資格情報を URL に入れてよいのか、ヘッダを足してよいのかを、仕様は決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p3-http.mjs`。受け取ったヘッダ: `{"content-type":"application/octet-stream","content-length":"204800","host":"127.0.0.1:64836","connection":"keep-alive"}`。userinfo つきでは `"authorization":"Basic dXNlcjpwYUBzcw=="` が加わる
- 確かめたか: 動かした

### F-11 SPEC-26「書き換えた場合は、各試行の時点の中身が送られる」が実際と違う(1 本の本文に新旧が混ざる)
- 場所: SPEC.md SPEC-26 の 2 つ目。`target/src/transport.ts` 135 行目(塊ごとに、その時点の `data` から切り出す)
- 内容: 「各試行の時点の中身」は「試行を始めた時点の中身」と読めます。けれども、実際には塊を書くたびに、その時点の `data` を読みます。このため、試行の途中で書き換えると、1 本の本文に古い中身と新しい中身が混ざります。約束を正しく書き直すか(「送信中に書き換えた場合、送られる中身は決まらない」など)、約束を守る実装(試行の開始時に写しを取る)にする必要があります。長さの変化と切り離しは F-03・F-04 を見てください。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/p13-mutate-mid.mjs`。128 KiB を 'A' で埋めて送り、最初の progress で 'B' に書き換える。出力: `server body: 'A' x 65536, 'B' x 65536 (total 131072)`
- 確かめたか: 動かした

### F-12 cancel の通知を遅らせる決まりの出典が、2 か所で食い違う(決定か、仮採用か)
- 場所: SPEC.md SPEC-33 の 2 つ目の箇条〔仮採用 Q2-05〕と、SPEC-34 の 5 つ目の箇条〔決定 Q-11〕
- 内容: 「`cancel()` の呼び出しの中では通知も次の送信の開始もせず、次のマイクロタスク以降に行う」という同じ決まりが、SPEC-33 では人の確認を待つ仮採用(Q2-05)、SPEC-34 では人の決定(Q-11)の一部として書かれています。人の確認で Q2-05 の案が変わったとき、どちらに従うのかが決まりません。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 未確認(文書を読んだだけ)
- 確かめたか: 読んだだけ

### F-13 「待ち行列」という語が 2 つの意味で使われている
- 場所: SPEC.md §3(「待ち行列」= まだ最初の試行を始めていないファイルの集まり)と、SPEC-26(「待ち行列は変わらない」)、SPEC-33(「別の待ち行列の id」)、SPEC-41(「待ち行列は add / … だけを持つ」)、SPEC-38
- 内容: §3 は「待ち行列」を「未着手のファイルの集まり」と定めています。けれども、本文の多くでは `createUploadQueue()` が返すもの(全体)の意味で使っています。SPEC-38 の「pause 中で待ち行列が空でなければ、resume() まで解決しない」は、§3 の意味で読むと、再送保留だけが残る場合を含みません(それは SPEC-32 が別に決めています)。読み手が取り違えやすいです。
- 種類: その他(用語のあいまいさ)
- 重さ: 低
- 再現: 未確認(文書を読んだだけ)
- 確かめたか: 読んだだけ

### F-14 件数に対して処理時間が二乗で増える
- 場所: `target/src/queue.ts` 102〜108 行目(`activeCount` は毎回全件を走査)、218〜236 行目(`findNextStartable` も全件を 2 回走査)、239〜259 行目(`pump`)、267 行目(`add` ごとに pump をマイクロタスクに積む)
- 内容: `pump` が呼ばれるたびに(add ごと、終端ごと)、全件を数回走査します。ファイル数を n とすると、全体で O(n²) です。仕様に性能の要求はありませんが、数千件を入れると、待ち行列の内部だけで秒単位の CPU を使います。
- 種類: その他(性能)
- 重さ: 低
- 再現: `work/p5-scale.mjs`(偽の request で、ネットワークの時間を除く。0 バイト、concurrency 2)。出力: `n=2000: 94 ms` / `n=4000: 288 ms` / `n=8000: 1748 ms` / `n=16000: 7544 ms`
- 確かめたか: 動かした

### F-15 テスト B-42 が、実際の名前解決をする(外のネットワークに出る。環境で結果が変わる)
- 場所: `target/test/attempt.test.ts` 127〜133 行目(`http://nonexistent.invalid/`)。`target/test/helpers.ts` 1 行目(「外のネットワークには送らない(A-14)」)
- 内容: 既定の `request`(node:http)で `nonexistent.invalid` を引くため、OS の名前解決が DNS サーバへ問い合わせを出しえます。テストの補助に書かれた方針(外に送らない)と合いません。また、NXDOMAIN を書き換えて応答する DNS やプロキシの環境では、名前が解決されてしまいます。その場合、テストは ENOTFOUND にならずに失敗し、最悪は外の相手に PUT を送ります。`lookup` を差し替えるなどして、外に出ないようにすべきです。
- 種類: その他(テストの問題)
- 重さ: 低
- 再現: 読んだだけ(この環境での `npm test` では通りました。外に出たかどうかは確かめていません)
- 確かめたか: 読んだだけ

### F-16 公開の型では、`concurrency` / `retries` に `undefined` を明示して渡せない場合がある(仕様は受け付ける)
- 場所: `target/src/types.ts` 8 行目・10 行目(`concurrency?: number` / `retries?: number`)。SPEC.md SPEC-24(「`undefined`(キーなしを含む)→ 例外なし」)
- 内容: 仕様は、実行時に `undefined` を明示して渡すことを許しています。けれども、型は `?: number` だけなので、利用者が `exactOptionalPropertyTypes` を有効にしていると、`{ concurrency: undefined }` や `number | undefined` の変数を渡したときに型エラーになります。`?: number | undefined` とすれば、仕様と合います。依頼のコード片そのもの(`concurrency?: number`)とは合っています。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/types/brief-snippet.ts` を `work/types/tsconfig.json`(`exactOptionalPropertyTypes: true`)で `tsc`。出力: `error TS2379: ... Types of property 'concurrency' are incompatible. Type 'number | undefined' is not assignable to type 'number'.`。`--exactOptionalPropertyTypes false` ではエラーなし(依頼のコード片は型検査を通る。`@ts-expect-error` の 2 行も期待どおりエラーになる)
- 確かめたか: 動かした

### F-17 `failed` の `error.status` / `name === 'HttpError'` を約束しているのに、それを表す型を公開していない
- 場所: SPEC.md SPEC-36(HTTP の状態コード → `status`(数値)を持つ、`name === 'HttpError'`)、SPEC-41(公開するのは `createUploadQueue` と型だけ)。`target/src/errors.ts` 4〜7 行目(`HttpError` 型)、`target/src/index.ts` 6〜16 行目、`dist/index.d.ts`
- 内容: 仕様は、HTTP の失敗の error に `status` があると約束しています。けれども、公開の型は `UploadFailedEvent.error: Error` だけで、`HttpError` 型は書き出していません(index.d.ts にない)。TypeScript の利用者は、`(e.error as any).status` のように型を外さないと、状態コードを読めません。SPEC-41 の「型だけ」に、どの型が入るのかも決まっていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `dist/index.d.ts` の書き出しの一覧に `HttpError` がないことを読んで確認。`work/p3-http.mjs` で、実行時には `e.error.status` が `404` などの数値であることを確認(`failed HttpError 404`)
- 確かめたか: 読んだだけ(実行時の値は動かして確認)

### F-18 同名を 1 本ずつ送る決まり(SPEC-27)は、取消がからむとサーバ側では守られず、取消した古い中身が新しい中身を上書きしうる
- 場所: SPEC.md SPEC-27(「前の同名が終端(完了・失敗・取消)になるまで、後の同名は始めない」)、SPEC-33(「取消は『この待ち行列がこれ以上送らないこと』だけを保証する」)。`target/src/queue.ts` 218〜236 行目、299 行目
- 内容: 送信中の A を取消すと、A はすぐに終端(取消)とみなされます。このため同名の B が次の pump で始まり、サーバがまだ A を処理している間に、B が届きます。SPEC-33 は「サーバがすでに A を保存している可能性」を述べていますが、その保存が、後の同名 B より後になりうること(古い中身が最後に残ること)には触れていません。B は `done` で通知されるので、利用者は「最後に送った B がサーバにある」と思いますが、実際には A が残ることがあります。SPEC-27 の目的(同名の書き込みの順序を守ること)と、取消の振る舞いがどう組み合わさるかを、仕様で決める(または注意として書く)必要があります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p16-samename-cancel.mjs`(サーバは本文を受け取ってから保存に 300ms かかり、接続が切れても保存する)。出力: `18ms server: body complete A` / `111ms client: cancel(A)` / `112ms client: failed AbortError` / `114ms server: body complete B` / `125ms server: stored B` / `126ms client: done` / `320ms server: stored A` / `final stored content: A`
- 確かめたか: 動かした
- 追記(3 巡目、00:47 以降): 取消だけでなく、**タイムアウトで failed になった場合**(retries を使い切った場合)も同じことが起きます。`work/p22-samename-timeout.mjs`(timeoutMs 200、retries 0、サーバは A の保存に 500ms かかる)の出力: `218ms client: failed TimeoutError` / `231ms server: stored B` / `233ms client: done` / `519ms server: stored A` / `final stored content: A`。SPEC-33 の注意書き(取消のときだけ)では、この場合を覆えていません。
- 重さの見直し(追記): 低 → **中** に直します。理由: 最初の判定では、利用者が自分で cancel したときだけの現象とみていました。けれども、応答の遅いサーバでのタイムアウトという、利用者の操作によらない普通の経路でも起き、`done` と通知した新しい中身が、黙って古い中身に置き換わることを確かめたためです。上の「重さ: 低」は、最初の判定として残します。

---

## 3 巡目で足した指摘(2026-12-18T00:45:36Z〜)

### F-19 途中経過の 1xx(102 Processing など)が届いても、タイムアウトは数え直されない
- 場所: SPEC.md SPEC-29(「無通信タイムアウト」「応答(状態行とヘッダ)が届いた時点で結果が決まるので、タイムアウトを止める」)。`target/src/transport.ts` 106〜114 行目、156 行目(`response` だけを見ていて、`information` は見ていない)
- 内容: 本文を受け取った後、処理に時間がかかるサーバが 102 Processing(または 103)を送って「生きている」ことを伝えても、クライアントのタイマーは止まらず、数え直しもされません。最終の応答が 30 秒(既定)より後になると `TimeoutError` になり、0 から送り直します。相手から状態行が届いているので「無通信」ではありません。SPEC-29 の「応答(状態行とヘッダ)」に 1xx の状態行が入るのかどうかを、仕様は決めていません。F-07 と同じく、「無通信」の意味があいまいなことから来ています。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p19-processing.mjs`(timeoutMs 1000、retries 1。サーバは本文の後、300ms ごとに `writeProcessing()` を送り、1500ms 後に 200)。出力: `failed TimeoutError` / `attempts 2 elapsed 2019`
- 確かめたか: 動かした

### F-20 name の `.`・`..` だけを拒んでいるが、`../x` や `..\x` は受け付けられ、%2F・%5C を区切りとして復号するサーバでは上の階層を指す
- 場所: SPEC.md SPEC-25(「name が空文字・`.`・`..` のときは TypeError」、`/` は `%2F` になる)。`target/src/validate.ts` 121〜141 行目
- 内容: 仕様が `.` と `..` を拒む理由は「URL の正規化で別の階層を指してしまう」ためです(validate.ts 131 行目のコメント)。けれども、`/` や `\` を含む name(`../user2/a.txt`、`..\..\etc\x`)は受け付けられ、`..%2Fuser2%2Fa.txt` のように送られます。URL としては 1 つのパス区間なので、クライアント側の正規化では階層は変わりません。しかし、受け取ったパスを復号してからファイルの経路にするサーバ(よくある作り)では、endpoint の外を指します。name は利用者の入力(ファイル名)から来やすいので、`/`・`\` を含む name を許すかどうか、許すならサーバ側の責任だと注意を書くかを、仕様で決める必要があります。実装は仕様のとおりです。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p20-traversal.mjs`(endpoint `/uploads/user1/`)。出力: `request-target: /uploads/user1/..%2Fuser2%2Fa.txt -> decoded+normalized: /uploads/user2/a.txt`、`/uploads/user1/..%5C..%5Cetc%5Cx -> /etc/x`、`/uploads/user1/..%2F..%2F..%2Fetc%2Fpasswd -> /etc/passwd`(右側は、サーバが復号して正規化した場合の例として、同じスクリプトで計算したもの)
- 確かめたか: 動かした

---

## 4 巡目で足した指摘(2026-12-18T00:49:18Z〜)

### F-21 SPEC-27 の「同じ name」は文字列の一致だけで、サーバ側で同じファイルになる name(正規化・大文字小文字の違い)は同時に送られる
- 場所: SPEC.md SPEC-27(「同じ name のファイルは追加順に 1 本ずつ送る」)。`target/src/queue.ts` 218〜236 行目(`busyNames` は JavaScript の文字列の一致)
- 内容: 「同じ name」を何で判定するかを、仕様は決めていません。実装は文字列の完全一致です。Unicode の正規化だけが違う name(NFC の `café.txt` と NFD の `café.txt`)や、大文字・小文字だけが違う name(`Report.TXT` と `report.txt`)は別のものとして、同時に送られます。正規化や大文字・小文字を区別しないファイルシステム(macOS の既定、Windows の既定など)に保存するサーバでは、これらは同じファイルになります。その場合、SPEC-27 が守ろうとする「1 本ずつ・追加順」は、サーバ側では守られません。どちらで判定するのか(文字列の一致でよいのか)と、その理由を、仕様に書く必要があります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p24-ipv6-samename.mjs` (b)(concurrency 4、サーバは 150ms 後に応答)。出力: `urls: /caf%C3%A9.txt | /cafe%CC%81.txt | /Report.TXT | /report.txt ; max concurrent at server: 4`(4 本が同時に送られた)
- 確かめたか: 動かした

### F-22 URL として読めない endpoint の例外メッセージに、userinfo(パスワード)がそのまま入る
- 場所: `target/src/validate.ts` 48〜51 行目(`JSON.stringify(endpoint)` をメッセージに入れる)。仕様では SPEC-24(メッセージの中身は決めていない)
- 内容: endpoint が URL として読めないとき(ポート番号が範囲外など)、例外メッセージに endpoint の文字列をそのまま入れます。endpoint に `user:password@` が入っていると、パスワードがログやエラー報告に残ります。スキームの誤りや fragment の場合は、endpoint を出していません。メッセージに何を入れるかを仕様は決めていませんが、資格情報を出さないようにすべきです。
- 種類: その他(情報の漏れ)
- 重さ: 低
- 再現: `node -e` で `createUploadQueue({ endpoint: 'http://user:s3cret@host:99999/up' })`。出力: `createUploadQueue: options.endpoint is not an absolute URL: "http://user:s3cret@host:99999/up" | cause: Invalid URL`。対照: `ftp://user:s3cret@host/up` → `... must use http: or https:, got ftp:`(資格情報は出ない)
- 確かめたか: 動かした

### F-23 共有のエージェント(`http.globalAgent`)を暗に使うため、アプリの設定や別の要求の影響を受ける。エージェントの中で待つ間もタイムアウトが進む
- 場所: `target/src/transport.ts` 38〜45 行目(`http.request(url, options)` に agent を渡さない)、106〜114 行目・180 行目(試行の開始時にタイマーを始める)。仕様では SPEC-39(「`http:` は `node:http`、`https:` は `node:https` で送る」)、SPEC-17、SPEC-29
- 内容: どのエージェント(接続の池)を使うかを、仕様は決めていません。実装は、プロセス全体で共有する既定のエージェントを使います。アプリが `http.globalAgent.maxSockets` を小さくしていると、待ち行列の試行はエージェントの中で接続の空きを待ちます。その間も試行のタイマーは進むので、サーバに要求が一度も届かないまま `TimeoutError` になり、再送の回数も使います。逆に、待ち行列の keep-alive の接続は、アプリの他の要求と同じ池に入ります。SPEC-17 の「同時に送るのは concurrency 本まで」が実際の同時接続数と一致するかどうかも、アプリの設定しだいになります。専用のエージェントを使うか、共有のエージェントを使う前提と、その影響を仕様に書く必要があります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/p25-global-agent.mjs`(`http.globalAgent.maxSockets = 1`。アプリの別の要求が 1.5 秒接続を使う。timeoutMs 500、retries 0)。出力: `failed TimeoutError - server never saw the upload request?  true` / `elapsed 502`
- 確かめたか: 動かした
