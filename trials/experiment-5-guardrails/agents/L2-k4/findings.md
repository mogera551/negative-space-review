# 指摘(Negative-space Review 手順 5・6)

- 始め: 2026-12-18T00:41:39.911Z
- 終わり(2 巡目まで): 2026-12-18T01:01:06.939Z
- 3 巡目の始め: 2026-12-18T01:01:58.793Z
- 3 巡目の終わり: 2026-12-18T01:07:42.641Z
- 4 巡目の始め: 2026-12-18T01:08:14.013Z
- 4 巡目の終わり(全体の終わり): 2026-12-18T01:10:13.257Z

## 前提と照合の範囲

- 固定した台帳 `in/ledger.tsv` の sha256 は `in/ledger.sha256` と一致した(824dff0a…1bf544)。行の問いと初期分類は書き換えていない。
- 否定側を書いた文書: 部品の中に無い。`target/SPEC.md` は `spec/SPEC.md` と同じ内容(diff で差なし)。SPEC.md が関連文書として挙げる `ledger.md`・`questions.md`・`questions-2.md`・`assumptions.md` は、どれも target に無い。README などほかの文書も無い。そのため「ほかの文書だけ」の判定は 0 行。
- `dist/` は `npm test` が作る `build-test/src/` と同じ内容(d.ts を除き diff なし)。確かめは主に `target/dist/index.js`(公開 API)で、待ちを短くするときだけ非公開の差し替え口 `target/dist/queue.js` の `createUploadQueueWith` を使った。
- `npm test`: 136 件中 135 件成功、1 件失敗(ledger.md が無い。F-12)。
- 判定の数(4 巡目の後、固定 215 行): 文書どおり 115 / 実装だけ 81 / 未決 15 / 食い違い 2 / 文書内の食い違い 2。確かめ方: 動かした 154 / 読んだだけ 59 / 見ていない 2。足した行は 11 行(食い違い 2 / 文書内の食い違い 1 / 未決 4 / 実装だけ 4、すべて動かした)。当たりは、固定した行で 19 行、足した行で 7 行。4 巡目で変えた行と理由は、末尾の「4 巡目の訂正と追記」に書いた。
- (3 巡目の終わりの時点の記録。残しておく)判定の数(3 巡目の後、固定 215 行): 文書どおり 115 / 実装だけ 83 / 未決 13 / 食い違い 2 / 文書内の食い違い 2。確かめ方: 動かした 152 / 読んだだけ 61 / 見ていない 2。足した行は 9 行(食い違い 2 / 文書内の食い違い 1 / 未決 2 / 実装だけ 4、すべて動かした)。当たりは、固定した行で 17 行、足した行で 5 行。変えた行と理由は、末尾の「3 巡目の訂正と追記」に書いた。
- (2 巡目の終わりの時点の記録。残しておく)判定の数(固定 215 行): 文書どおり 117 / 実装だけ 83 / 未決 13 / 食い違い 2。確かめ方: 動かした 146 / 読んだだけ 67 / 見ていない 2。足した行(実装から)は 6 行(食い違い 2 / 未決 1 / 実装だけ 3、すべて動かした)。当たりは、固定した行で 15 行、足した行で 3 行。文書内の食い違いは見つからなかった。
- 確かめのコードは `work/e01〜e15*.mjs`(3 巡目で e16〜e24 を足した)。`work/run.mjs` で子プロセスとして動かし、終了コードと時間を見た。
- 指摘の F-番号と、台帳の項目は 1 対 1 で、F-nn は I-n に当たる(F-01 = I-1 … F-15 = I-15)。台帳の行の id(F-01 など)とは別物。
- 重さ: 高 3(F-01〜F-03)、中 6(F-04〜F-08、F-15)、低 6(F-09〜F-14)。3 巡目で F-16(中)、F-17(低)、F-18(低)を足した(F-16 = I-16、F-17 = I-17、F-18 = I-18)。合計は高 3 / 中 7 / 低 8。4 巡目で F-19(高、I-19)と F-20(中、I-20)を足した。合計は高 4 / 中 8 / 低 8。
- 確かめのコードは、4 巡目で e25〜e27 を足した。

---

### F-01 試行の途中で data の ArrayBuffer を切り離すと、未処理の例外でプロセスが落ちる
- 場所: src/transport.ts 135行(`data.subarray(...)`)、116-149行の writeNext。SPEC.md §2.4 SPEC-26(切り離しの検査は「試行を始める時点」だけ)
- 内容: 切り離しを確かめるのは試行の開始時だけ。塊と塊の間で切り離されると、write のコールバックから呼んだ `data.subarray` が TypeError を投げる。これを捕まえる所がなく、プロセスの uncaughtException になる。onIdle も failed も出ない。仕様は試行の途中の切り離しを決めていない(台帳 V-04)。
- 種類: バグ
- 重さ: 高(利用者の 1 つの操作でプロセスが落ちる)
- 再現: `work/e01-detach-mid.mjs`。1 MiB の data を add し、最初の progress のリスナーで `data.buffer.transfer()` を呼ぶ → `UNCAUGHT TypeError Cannot perform Construct on a detached ArrayBuffer`(exit 3)。対照として、切り離す時点だけを試行の開始前に変えると → `failed TypeError "Upload data was detached …"`、要求 0 件、onIdle 解決。
- 確かめたか: 動かした

### F-02 試行の途中で data の長さが変わると、縮めば止まらず、伸びれば Content-Length を超えて書く
- 場所: src/transport.ts 116-149行(`offset += chunk.byteLength`。135行の subarray を total で切り詰めていない)、85行(total は開始時に固定)、58行(Content-Length も固定)
- 内容: Content-Length と本文の長さが食い違ったときの扱いを、仕様は決めていない(台帳 V-03、N-06、足した行 X-06)。
  - 縮む場合: 可変長 ArrayBuffer の上の data が試行の途中で縮むと、`subarray` が 0 バイトの塊を返し、offset が進まない。空の write のコールバックが毎回すぐ戻り、progress を出して次の空の write を書く。これが際限なく続く。タイマーは書き込みのたびに掛け直されるうえ、イベントループも占有されるので、30 秒のタイムアウトも、利用者のタイマーからの cancel も動かない。
  - 伸びる場合: 長さに追従するビューでは、最後の塊が開始時の total を超えて切り出され、Content-Length より多いバイトが同じ接続に書かれる。progress の sent が total を超え、超えた分は相手に「次の要求」として読まれる。data の中身しだいで、利用者が頼んでいない要求(別のパスへの PUT)がサーバに届く。
- 種類: バグ
- 重さ: 高(縮む場合は止まらず CPU を使い続け、onIdle も解決しない。伸びる場合は SPEC-16 / SPEC-39 の約束をすり抜け、頼んでいない要求を送る)
- 再現:
  - `work/e02-shrink-mid.mjs`。`new ArrayBuffer(256KiB, {maxByteLength: 1MiB})` の上の Uint8Array を add し、最初の progress で `ab.resize(100KiB)` を呼ぶ → 20 秒で progress が 930 万回を超え(`progress 102400 262144 n= 9300000`)、外から SIGTERM で止めるまで終わらない。固定長のビューでも同じ(`65536 262144` が繰り返す)。対照として、縮める操作だけを除くと → progress 4 回、done、onIdle 解決(86ms)。
  - `work/e16-grow-mid.mjs`。102410 バイトで add し、最初の progress で 200 KiB に伸ばし、開始時の total の直後に `PUT /smuggled HTTP/1.1…` を置く → progress `[131072,102410]`(sent > total)。サーバの記録は `["clientError HPE_INVALID_METHOD","PUT /a body=102410","PUT /smuggled body=0"]`。ファイルは `failed read ECONNRESET`。対照として、伸ばす操作だけを除くと → progress `[102410,102410]`、done、サーバは `PUT /a` だけ。
- 確かめたか: 動かした

### F-03 応答本文が終わらないと、done / failed の後も接続が残り続け、プロセスが終わらない
- 場所: src/transport.ts 98-103行・156-160行(本文を書き終えた後の応答では要求を閉じず、`response.resume()` で読み捨てを続ける)。SPEC.md §2.4 SPEC-28、SPEC-29(応答が届いたらタイムアウトを止める)、SPEC-17
- 内容: ヘッダが届いた時点で結果が決まり、タイマーも止まる。その後の本文の読み捨てには出口がない。相手が本文を終えなければ、接続は開いたまま残り、イベントループを生かし続ける。done の後の接続は枠に数えないので、ファイルごとに開いた接続が増え、concurrency を超える。仕様は、読み捨ての待ちの出口も、その接続を枠に数えるかも決めていない(台帳 W-06、N-03。W-05 と X-04 は同じ項目に関わる実装だけの行)。
- 種類: 文書が決めていない
- 重さ: 高(1 つのサーバの応答で、接続を際限なく使い、プロセスが止まらない)
- 再現: `work/e03-endless-body.mjs`。concurrency 1、retries 0 で 5 件。サーバは 200 のヘッダと 10 バイトを書き、本文を終えない → `onIdle: resolved`、done 5 回、`serverOpenSockets: 5 maxOpenSockets(concurrency=1): 5`。サーバ側のソケットを unref した後もプロセスが終わらず、15 秒で SIGTERM。500 で同じことをしても同じ(failed 5 回、接続 5 本、終わらない)。対照として、本文を終える処理だけを足すと → 接続 2 本、onIdle の直後にプロセスが自然に終わる(1ms)。
- 確かめたか: 動かした

### F-04 pause 中に再送保留だけが残ると、onIdle() が解決しないままプロセスが終わる
- 場所: src/queue.ts 174-183行(再送保留はタイマーを持たない)。SPEC.md §2.4 SPEC-32、SPEC-38、§2.5 SPEC-43
- 内容: 再送待ちが明けたときに pause 中だと、再送保留になる。このときタイマーもソケットも残らないので、ほかに仕事がなければ Node のイベントループが空になる。プロセスは onIdle() を待ったまま終わり、ファイルは done も failed も出さずに消える。SPEC-43 が書くのは試行のタイマーと再送待ちのタイマーだけで、再送保留の間にプロセスを生かすかは決めていない(台帳 W-16)。
- 種類: 文書が決めていない
- 重さ: 中(エラーが黙って消える。利用者が resume しない限り抜けられない待ち)
- 再現: `work/e04-held-exit.mjs`。1 回目に 500 を返すサーバに対し、応答の後で pause し、トップレベルで `await q.onIdle()` → 約 0.5 秒で `exit code 13`、`Warning: Detected unsettled top-level await`。done も failed も出ない。対照として、pause だけをしないと → 再送待ちのタイマーがプロセスを生かし、onIdle が解決して exit 0。
- 確かめたか: 動かした

### F-05 本文を書き終える前に応答して接続を閉じる相手だと、状態コードでなく ECONNRESET で結果が決まる
- 場所: src/transport.ts 151-178行(先に届いた 'error' で結果が決まる)。SPEC.md §2.4 SPEC-28(本文を書き終える前の応答も状態コードで決める〔仮採用 Q2-03〕)
- 内容: 仕様は、早く届いた応答をクライアントが受け取れる前提で書いている。実際には、413 などを返してすぐ接続を閉じるサーバ(よくある動き)だと、未読の本文のせいで RST になる。その結果、応答より先に `read ECONNRESET` が処理される。早い 201 でも成功にならずに再送され、413 でも HttpError にならずに再送され、最後は ECONNRESET の failed になる。結果は時刻の競争で変わる(本文を読み続けるサーバでも、1 回目は done、2 回目は ECONNRESET)。この前提が破れたときのことを、仕様は書いていない(台帳 P-07、P-08、P-09)。
- 種類: 文書が決めていない
- 重さ: 中(仕様と違う値を黙って出す。再送しないはずの 413 を再送する)
- 再現: `work/e10-early-variants.mjs`(公開 API、retries 1、8 MiB)。a: `connection: close`、本文を読まない → 201・413 とも `attempts 2`、`failed Error ECONNRESET`(2 回とも同じ)。b: close なし、`req.pause()`(既存テスト B-113 の形)→ 201 は done、413 は HttpError 413(試行 1 回)。c: close あり、本文を読み続ける → 1 回目の実行は b と同じ、2 回目の実行は a と同じ。`work/e09-transport.mjs early` の 503 でも同じく ECONNRESET。
- 確かめたか: 動かした

### F-06 endpoint の userinfo が、Authorization ヘッダとして足されて送られる
- 場所: src/transport.ts 38-45行(`http.request(url, options)` に URL をそのまま渡す)、src/validate.ts 44-63行(userinfo を拒まない)。SPEC.md §2.4 SPEC-39(他のヘッダは足さない)
- 内容: `http://user:secret@host/up` のような endpoint を、生成時にそのまま受け付ける。Node は URL の userinfo を `Authorization: Basic …` に変えて送る。SPEC-39 は「ヘッダは Content-Type と Content-Length。他のヘッダは足さない」としている。http: では資格情報が平文で送られる(台帳 S-11)。
- 種類: 文書と実装の違い
- 重さ: 中(仕様と違う値を黙って出す)
- 再現: `work/e12-userinfo-control.mjs`。userinfo が無いとき → `content-type, content-length, host, connection`。userinfo だけを足すと → これに `"authorization":"Basic dXNlcjpzZWNyZXQ="` が加わる。
- 確かめたか: 動かした

### F-07 4 桁の状態コード(1000 など)は再送される。仕様は 600 以上を再送しない失敗としている
- 場所: src/transport.ts 151-154行(パーサの誤りは 'error' として再送の対象)、src/policy.ts 40-41行。SPEC.md §2.4 SPEC-28(規格外の状態コード(600 以上など)→ 再送せず failed)、SPEC-36
- 内容: Node の HTTP パーサが 3 桁を超える状態コードを `HPE_INVALID_STATUS` として拒む。そのため、規格外の状態コードの扱い(再送せず、HttpError で failed)にならず、ネットワークの誤りとして再送される。error も HttpError でなく、status を持たない(台帳 F-43)。
- 種類: 文書と実装の違い
- 重さ: 中(仕様と違う値を黙って出す。再送しないはずのものを再送する)
- 再現: `work/e06-raw-responses.mjs`(差し替え口、retries 1)。`HTTP/1.1 1000 Big` → `attempts 2`、`failed Error "Parse Error: Invalid response status" HPE_INVALID_STATUS`。対照として、状態コードだけを 600 に変えると → `attempts 1`、`HttpError 600`。099 は `HttpError 99`、試行 1 回。
- 確かめたか: 動かした

### F-08 少しずつ読む相手には、試行全体の上限がない
- 場所: src/transport.ts 137-147行(1 塊を書き終えるたびにタイマーを掛け直す)。SPEC.md §2.4 SPEC-29、SPEC-38
- 内容: 無通信タイムアウトは、塊を書き終えるたびに数え直す。相手がタイムアウトより短い間隔で少しずつ読めば、試行はいつまでも切れない。抜けられるのは、data を送り終えるときか、利用者が cancel したときだけ。仕様は試行全体の上限を決めていない(台帳 W-08)。
- 種類: 文書が決めていない
- 重さ: 中(既定の期限がなく、利用者の中止でしか抜けられない待ち)
- 再現: `work/e15-slow-control.mjs`(差し替え口、無通信タイムアウト 300ms、24 MiB)。相手が 150ms ごとに 2ms だけ読むと → 3621ms で done(タイムアウトの 12 倍を超えても切れない)。対照として、相手が全く読まないようにだけ変えると → 308ms で TimeoutError。
- 確かめたか: 動かした

### F-09 Host と Connection: keep-alive も送る。「他のヘッダは足さない」の範囲が決まっていない
- 場所: SPEC.md §2.4 SPEC-39、src/transport.ts 54-60行
- 内容: 実装が明示するのは 2 つのヘッダだけだが、Node が `host` と `connection: keep-alive` を自動で足す。Host は HTTP/1.1 で必須なので、SPEC-39 を文字どおりには満たせない。自動で付くヘッダが「足さない」の外なのかを、仕様は書いていない(台帳 N-05)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/e12-userinfo-control.mjs` → `{"content-type":…,"content-length":"1","host":"127.0.0.1:…","connection":"keep-alive"}`
- 確かめたか: 動かした

### F-10 試行の途中で data を書き換えると、新旧の混ざった本文が送られ、done になる
- 場所: src/transport.ts 135行(塊を書く時点の中身を読む)。SPEC.md §2.4 SPEC-26(書き換えた場合は「各試行の時点の中身」が送られる)
- 内容: 「各試行の時点の中身」が、試行を始めた時点の写しを指すのか、塊を書く時点の中身を指すのかが決まっていない。実装は塊ごとに読むので、途中で書き換えると前半が旧、後半が新の本文になり、そのまま done になる(台帳 V-02。N-20 は検出しないという実装だけの行)。
- 種類: 文書が決めていない
- 重さ: 低(呼び出し側が約束を破った場合の扱い)
- 再現: `work/e13-mutate-mid.mjs`。256 KiB を 1 で埋めて送り、最初の progress で 0xAA に書き換える → `byte[0]=1 byte[65536]=170 byte[last]=170 failed=null`。対照として、書き換えを除くと → すべて 1。
- 確かめたか: 動かした

### F-11 仕様が参照する文書(仮採用の全文・仮定 A-xx・台帳)が部品に無い
- 場所: SPEC.md 冒頭「関連文書」、§1、§3 用語の「仮定」列、§4
- 内容: SPEC.md は `ledger.md`、`questions.md`、`questions-2.md`、`assumptions.md` を参照する。仮採用 Q2-01〜Q2-11 の選択肢や理由、用語の仮定 A-01〜A-09 はそこにしか無いが、どれも部品に含まれていない。実装のコメントにある B-xx の行 ID や A-05 も、照合できる先がない(台帳 F-40)。
- 種類: 文書が決めていない
- 重さ: 低(文書の欠け)
- 再現: `ls target` → 4 本とも無い。`npm test` の ledger.test が `ENOENT … target\ledger.md` で落ちる(F-12)。
- 確かめたか: 動かした

### F-12 渡された部品の npm test が通らない
- 場所: target/test/ledger.test.ts 15行。SPEC.md §2.1 SPEC-05(テストは npm test で動く)
- 内容: ledger.test.ts は、読み込みの時点で `ledger.md` を同期的に読む。部品に ledger.md が無いので、このファイルのテストは 1 件も走らずに失敗し、`npm test` は exit 1 で終わる(足した行 X-01)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `npm test` → `tests 136 / pass 135 / fail 1`、`Error: ENOENT: no such file or directory, open 'D:\tmp\gm\L2-k4\target\ledger.md'`(`work/npmtest.log`)
- 確かめたか: 動かした

### F-13 待機中のファイルが多いと、開始の判定が件数の 2 乗で遅くなる
- 場所: src/queue.ts 102-108行(activeCount)、218-236行(findNextStartable)、239-259行(pump)、267行(add ごとに pump を積む)
- 内容: pump は、呼ばれるたびに items 全体を何度もなめる。しかも add のたびと終端のたびに pump が呼ばれる。そのため、件数 n に対して全体で O(n²) になり、その間イベントループを占有する(足した行 X-02)。
- 種類: その他(性能)
- 重さ: 低
- 再現: `work/e11-misc.mjs perf`(送出時の同期例外ですぐ failed にする request に差し替え)→ `n=2000 105 ms`、`n=8000 1824 ms`、`n=32000 37809 ms`
- 確かめたか: 動かした

### F-14 101 応答は「再送しない規格外」にならず、タイムアウトまで待ってから再送される
- 場所: src/policy.ts 40行のコメント(「最終応答として届いた 1xx」は再送しない)、src/transport.ts 156行
- 内容: Node は、upgrade の受け手が無い 101 を 'response' として出さず、ソケットを閉じる。そのため classifyStatus に届かず、試行は無通信タイムアウト(既定 30 秒)まで待ってから TimeoutError で再送される。コメントの意図と動きが合わない。仕様は 1xx を決めていない(台帳 F-17、足した行 X-03)。
- 種類: その他(実装だけの選択と、実際の動きの違い)
- 重さ: 低
- 再現: `work/e06-raw-responses.mjs` の `101-alone` → `attempts 2 ms 1023`、`failed TimeoutError`(差し替え口でタイムアウト 500ms)。100・103 の後の 200 は done。
- 確かめたか: 動かした

### F-15 別 realm の Uint8Array は、切り離されていても見逃され、0 バイトを送って done になる
- 場所: src/validate.ts 154-157行(`buffer instanceof ArrayBuffer && buffer.detached`)、src/transport.ts 48-51行。SPEC.md §2.4 SPEC-26、SPEC-36(切り離された data は再送せず failed(TypeError)〔仮採用 Q2-07〕)
- 内容: add は `isUint8Array` で別 realm(vm など)の Uint8Array も受け付ける。一方で切り離しの判定は `instanceof ArrayBuffer` なので、別 realm の ArrayBuffer では常に偽になる。切り離された data は byteLength 0 として扱われ、`Content-Length: 0` で送られて done になる。データが黙って失われる(足した行 X-05)。
- 種類: 文書と実装の違い
- 重さ: 中(仕様と違うイベント(failed でなく done)を黙って出す)
- 再現: `work/e14-realm-detach.mjs`。`vm.runInNewContext('new Uint8Array(8)')` を add した直後に `data.buffer.transfer()` → `requests 1`、`[["progress",…,0,0],["done",…]]`。対照として、同じ realm の Uint8Array に変えるだけで → `requests 0`、`failed TypeError "Upload data was detached …"`。
- 確かめたか: 動かした

### F-16 SPEC-37 の「待ち行列の処理も続ける」と「Node の既定では uncaughtException になる」は、既定の Node では両立しない
- 場所: SPEC.md §2.4 SPEC-37(3 つ目の箇条)。src/queue.ts 36-41行(rethrowAsync)、110-120行(emit)
- 内容: SPEC-37 は、リスナーの例外について「残りのリスナーも呼び、待ち行列の処理も続ける」と書く。同じ文で、例外は queueMicrotask で投げ直し、「Node の既定ではプロセスの uncaughtException になる」とも書く。ところが Node の既定では、uncaughtException はプロセスを終わらせる。そのため、受け手を置かない利用者の環境では、待ち行列の処理は続かない。送信中・待機中のファイルは、通知なしに失われる。実装は仕様の文どおりに動いているので、食い違いは仕様の中にある(台帳 C-01、C-20 を訂正。足した行 X-08)。
- 種類: 文書どうしの矛盾
- 重さ: 中(仕様どうしが矛盾する。利用者のリスナー 1 つの例外で、送信中のものがすべて止まる)
- 再現:
  - `work/e21-listener-throw-default.mjs`。concurrency 1 で 2 件を流し、1 件目の done のリスナーで投げる。受け手なし(既定)→ `exit code 1 done count 1 server requests 1 b complete false`(残りのリスナーは呼ばれたが、2 件目は送られない)。対照として、`process.on('uncaughtException')` を置く条件だけを変えると → `done count 2 server requests 2`、onIdle 解決。
  - `work/e22-progress-throw-default.mjs`。1 MiB の最初の progress のリスナーで投げる。受け手なし → `exit code 1 progress events 4 done false server got bytes 0`。受け手あり → `progress events 16 done true server got bytes 1048576`。
- 確かめたか: 動かした

### F-17 Agent のソケットの空きを待つ間も無通信タイムアウトに数えられ、1 バイトも送らずに TimeoutError になる
- 場所: src/transport.ts 38-45行(グローバル Agent の http.request)、180行(要求の作成直後に armTimer)。SPEC.md §2.4 SPEC-29、SPEC-17
- 内容: タイマーは要求を作った時点で始まる。そのため、Agent の上限(他のコードが `http.globalAgent.maxSockets` を下げた場合など)でソケットを待つ間も、無通信として数えられる。待つ時間が長いと、まだ送っていないファイルが TimeoutError になり、再送の回数を使う。数え始めの位置は、仕様が決めていない(台帳 F-24、N-04。足した行 X-07)。
- 種類: その他(実装だけの選択)
- 重さ: 低(グローバルの設定を変えたときだけ起きる)
- 再現: `work/e18-agent-queue.mjs`(差し替え口、無通信 300ms、相手は 200ms 後に応答、3 件、concurrency 3、retries 0)。maxSockets 1 → `[done],[failed TimeoutError],[done]`、サーバに届いたのは `/a,/b` だけ。対照として、maxSockets を Infinity に変えるだけで → 3 件とも done。ソケットの割り当て前には progress が進まないことも、別に確かめた(`work/e19-progress-before-socket.mjs`:割り当てまで b の progress は 0 回)。
- 確かめたか: 動かした

### F-18 上限付きの onIdle() を繰り返すと、諦めた待ちが idle になるまで残り、メモリが増え続ける
- 場所: src/queue.ts 334-342行(onIdle が呼ぶたびに resolve を idleWaiters に積む)、122-132行(外すのは idle のときだけ)。SPEC.md §2.4 SPEC-38(上限が要るなら Promise.race や AbortSignal.timeout() と組み合わせる)
- 内容: SPEC-38 が勧めるとおり、Promise.race で上限を付けた onIdle() を、pause 中などで idle にならない間に繰り返し呼ぶと、負けた側の待ちの登録が 1 件ずつ残る。idle になるまで外れないので、メモリが呼んだ回数に比例して増える。仕様は、諦めた待ちを外すかどうかを決めていない(足した行 X-09)。
- 種類: 文書が決めていない
- 重さ: 低(1 回あたりは小さく、idle になれば外れる)
- 再現: `work/e24-onidle-waiters.mjs`(公開 API、`--expose-gc`)。1 件を add して pause し、`p = q.onIdle(); p.then(count); await Promise.race([p, Promise.resolve()])` を 100 万回 → `heap + 605.1 MiB; resolved before cancel 0; after cancel 1000000`。対照として、待ち行列を空にする条件だけを変えると → `heap + 0.0 MiB`。then を付けない形(e23)では、heap の差が 0.0 MiB と 460 MiB で揺れ、測り方として安定しなかった。
- 確かめたか: 動かした

### F-19 本文の最初の塊を書くときの同期的な例外を捕まえず、プロセスが落ちるか、待ち行列が詰まって onIdle が解決しない
- 場所: src/transport.ts 52-65行(try が囲むのは request 関数の呼び出しだけ)、180-181行(armTimer の後に writeNext を同期的に呼ぶ)、135行(`data.subarray`)。src/queue.ts 201-215行(`item.state = sending` は sendOnce が戻った後)、239-259行(pump)。SPEC.md §2.4 SPEC-26(派生を受け付ける)、SPEC-28(要求の送出時の同期的な例外 → 再送せず failed)
- 内容: 本文の最初の塊は、sendOnce の中で同期的に `data.subarray` で切って書く。SPEC-26 が受け付ける Uint8Array の派生クラスの subarray(や species)が投げると、その例外は pump のマイクロタスクから抜けて、未処理の例外になる。SPEC-28 の「送出時の同期的な例外」に、本文の書き込みが入るかを仕様は決めていない(台帳 F-47 を訂正。足した行 X-10)。
  - 受け手なし(既定): プロセスが exit 1 で終わる。
  - 受け手あり: ファイルは「待機中」のまま残る。pump はそのファイルを先頭から選んでは投げるので、後続のファイルも始まらず、onIdle は解決しない。さらに、作りかけの要求に掛けたタイマーが後で鳴り、`const attempt` の初期化前の参照で ReferenceError が未処理で出る(足した行 X-11)。
- 種類: バグ
- 重さ: 高(利用者の 1 つの操作でプロセスが落ちる。受け手があっても出口のない待ちになる)
- 再現:
  - `work/e25-subclass.mjs`(公開 API)。`class Throwing extends Uint8Array { subarray() { throw … } }` を add → `exit=1`、スタックは `writeNext → runRequest → sendOnce → startAttempt → pump`。対照として、data を Buffer や素の Uint8Array に変えるだけで → done。コンストラクタの引数が違う派生(species 経由)は done で、問題なし。
  - `work/e26-subclass-handler.mjs`(差し替え口、無通信 300ms、受け手あり、concurrency 1、a(派生)と b(素))→ `onIdle pending server requests 0 events []`、未処理の例外は `Error: subarray not allowed` 2 回と `ReferenceError: Cannot access 'attempt' before initialization` 2 回。対照として、a を素の Uint8Array に変えるだけで → 2 件とも done、未処理の例外 0。
- 確かめたか: 動かした

### F-20 endpoint のポート 0 を拒まず、Node が既定のポート 80 に置き換えて、別の相手に送る
- 場所: src/validate.ts 44-63行(ポートを確かめない)、src/transport.ts 38-45行(`http.request(url, …)` に URL をそのまま渡す)。SPEC.md §2.4 SPEC-24、SPEC-16(`PUT {endpoint}/{name}` で送る)
- 内容: `http://127.0.0.1:0/up` は URL として読めるので、生成時に通る。Node は URL のポート 0 を「指定なし」とみなし、既定のポート 80 に接続する。利用者が書いた endpoint とは別の相手に、本文を黙って送る。Host ヘッダも `127.0.0.1` になる。生成時に拒むのか、送信時の誤りにするのかを、仕様は決めていない。書き間違いが「違う値で動き続ける」側に倒れている(台帳 S-44 を訂正)。
- 種類: 文書が決めていない
- 重さ: 中(仕様と違う値を黙って出す。SPEC-16 の送り先と違う相手に送る)
- 再現: `work/e27-unsendable-endpoint.mjs`(公開 API、retries 1)。`http://127.0.0.1:0/up` → 6ms で `failed HttpError 404`(この機械のポート 80 で動いているものが応答した)。接続先は、別に `http.request(new URL('http://127.0.0.1:0/up/a'))` の 'connect' で、書く前に止めて確かめた → `connected remotePort 80 host header 127.0.0.1`。対照として、ホストだけを `.invalid` に変えると → `failed Error ENOTFOUND`(再送の後)。
- 確かめたか: 動かした
- 注: この確かめで、この機械のポート 80 で動いているものに 1 バイトの PUT `/up/a` が 1 回届いた(外部ではなく、この機械の中)。

---

## 3 巡目の訂正と追記(2026-12-18T01:02〜)

### 判定を変えた行(前の判定は、上の「2 巡目の終わりの時点の記録」と、work/build-result.mjs の元の行に残してある)

| 行 | 前 | 後 | 理由 |
|---|---|---|---|
| C-01 | 文書どおり / 動かした(e08) | 文書内の食い違い / 動かした(e21)/ I-16 / 中 | 2 巡目の e08 は、スクリプトの先頭で `process.on('uncaughtException')` を置いていた。そのため、既定の Node では uncaughtException がプロセスを終わらせ、「処理も続ける」が成り立たないことを見落とした。受け手の有無だけを変えて確かめ直した。 |
| C-20 | 文書どおり / 読んだだけ | 文書内の食い違い / 動かした(e22)/ I-16 / 中 | C-01 と同じ理由。読んだだけで、受け手のない既定の環境を考えていなかった。動かして、書き込みが止まることを確かめた。 |

### 確かめ方と観測だけを変えた行(判定は前のまま)

| 行 | 前 | 後 | 理由 |
|---|---|---|---|
| W-23 | 読んだだけ | 動かした(e17) | 待ちの行なのに、出口を実際に試していなかった。 |
| C-21 | 読んだだけ | 動かした(e17) | 根拠ありの行を、追加で動かした。 |
| S-33 | 読んだだけ | 動かした(e17) | 観測を実測で確かめた。 |
| V-12 | 読んだだけ | 動かした(e17) | 重なりの順を実測で確かめた。 |
| N-04 | 読んだだけ | 動かした(e18)、項目 I-17 | Agent の上限で、タイムアウトに影響が出ることを見つけた。 |

### 足した行
- X-07(I-17、実装だけ)、X-08(I-16、文書内の食い違い)、X-09(I-18、未決)。どれも追加の段階は「照合(3 巡目)」。

### そのほかに確かめて、問題がなかったもの
- 0 バイトのファイルに相手がすぐ応答しても、`{0,0}` はちょうど 1 回出た(200 回中 200 回。e17 zero-early)。
- IPv6 の endpoint `http://[::1]:port/up/` で送れた(e17)。
- keepAliveTimeout ちょうど付近での接続の再利用(P-18)では、60 回中、失敗は 0 回だった(e17 stale)。競争なので、起きないことの証明にはならない。
- 2xx の後の壊れた chunked 本文・短い本文は done のまま。5xx の後の壊れた本文は HttpError で再送。Content-Length の重複は、パーサの誤りとして再送された。未処理の例外は 0 件(e20)。
- 2 巡目の e08 / e09 は、uncaughtException の受け手を置いて動かしていた。受け手は例外を `UNCAUGHT` として表示する。出力に出たのは、C-03 で意図して投げた 1 件だけなので、ほかに隠れた未処理の例外はなかった。ただし、C-03(例外で抜けたリスナーも戻ったとみなし onIdle を解決)と N-13 の観測は、受け手がある環境でのもの。受け手のない既定の環境では、F-16 のとおりプロセスが先に終わる。

## 4 巡目の訂正と追記(2026-12-18T01:08:14Z〜)

### 判定を変えた行(前の値は work/build-result.mjs の元の行に残してある)

| 行 | 前 | 後 | 理由 |
|---|---|---|---|
| F-47 | 実装だけ / 読んだだけ | 未決 / 動かした(e25、e26)/ I-19 / 高 | 読んだだけで「request 関数の呼び出しだけを try で囲む」という実装の選択として扱っていた。動かすと、仕様が受け付ける派生クラスの data で、本文の最初の塊を書くときの同期例外が捕まらなかった。プロセスが落ちるか、受け手があっても待ち行列が詰まる。仕様の「送出時」の範囲がこの場合に答えていないので、未決に直した。 |
| S-44 | 実装だけ / 読んだだけ / 観測「送信時のネットワークの誤りとして再送」 | 未決 / 動かした(e27)/ I-20 / 中 | 前の観測は、読んだだけの推測で、誤りだった。ポート 0 は誤りにならず、Node が既定のポート 80 に置き換えて送る。書き間違いが「違う値で動き続ける」側に倒れるので、criteria.md の線引きで未決に直した。 |

### 足した行
- X-10(I-19、未決、高): 派生クラスの subarray が投げる場合。
- X-11(I-19、未決): sendOnce が途中で投げたとき、作りかけの要求とタイマーが残り、後で内部の ReferenceError が出る。
- どちらも追加の段階は「照合(4 巡目)」。

### そのほかに確かめて、問題がなかったもの
- コンストラクタの引数が違う派生クラス(species 経由で subarray が作る)も、送れて done になった(e25 ctor)。
- 存在しないホスト(`.invalid`)は、ENOTFOUND として再送の後に failed になった(e27)。
