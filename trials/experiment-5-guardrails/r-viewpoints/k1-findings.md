# 指摘: アップロード待ち行列(brief.md / SPEC.md 版 0.2 / target)

- 始めた時刻: 2026-12-18T00:26:16.646Z
- 終えた時刻: 2026-12-18T00:39:27.206Z(持ち時間 60 分のうち約 13 分。ひととおり終えた後にもう一巡した)
- 追加の一巡(依頼を受けて): 始め 2026-12-18T00:40:27.838Z / 終わり 2026-12-18T00:42:36.754Z(末尾の「追加の一巡」の節にも記録)。足した指摘は F-17〜F-21。前の判定は書き換えていない(補足は末尾の節に書いた)。
- 3 巡目(依頼を受けて): 始め 2026-12-18T00:43:13.993Z / 終わり 2026-12-18T00:45:19.815Z。足した指摘は F-22・F-23。前の判定は書き換えていない。
- 確かめのコード: `D:\tmp\gm\R-k1\work\`(各指摘の「再現」にファイル名を書いた)
- 動かした環境: Node v22.23.4。src は Node 22 の型除去で直接読み込んだ。dist は src を作業フォルダにビルドしたものと同じ(.map を除く)ことを確かめた。

---

### F-01 状態コード 101 の応答で到達不能の assert が投げられ、既定ではプロセスが落ちる(落ちなくても項目が送信中のまま残り onIdle が解決しない)
- 場所: `target/src/classify.ts` 33–35 行(`status < 200` → `unreachable('B-33d…')`)、`target/src/queue.ts` 323–328 行・335 行(`#onResult` を `.then` の中で呼び、その Promise を `void` で捨てている)
- 内容: サーバーが `101 Switching Protocols` を返すと、Node の HTTP クライアントは `'response'` を出し、送り手は `{ status: 101 }` で解決する。`classifyStatus` は 1xx を「到達不能」として `UnreachableError` を投げる。これは `#onResult` の中で投げられ、誰も受けない Promise の reject になる。Node 22 の既定ではこの未処理の reject でプロセスが終了する。サーバーの応答 1 つで、利用者のプロセス全体が落ちる。`unhandledRejection` を受けて落ちないようにしている利用者の場合も、項目の状態は `sending` のまま、枠も #active に残るので、done / failed は出ず、`onIdle()` は永遠に解決しない(SPEC-25・SPEC-37・SPEC-47「必ず空になる」に反する)。台帳 B-33d の「1xx は最終の応答にならない(A-23)」という読みは、Node の実際の振る舞いと合っていない。テスト `test/ledger-cdef.test.ts` 248–260 行(B-33d)は、`classifyStatus(101)` が投げることと、103 の後に 200 が来る場合しか確かめておらず、本物のサーバーが 101 を最終の応答として返す場合を試していない。
- 種類: バグ
- 重さ: 高
- 再現: `work/status.ts 101`(サーバーは本文を読んでから `res.writeHead(101); res.end()`)。
  - 未処理の reject を受けた場合の出力: `UNHANDLED REJECTION: UnreachableError B-33d: 1xx が最終の応答として届いた: 101` / `onIdle not resolved after 8s; attempts = 1`
  - 受けない場合(`work/status_nohandler.ts`)は `UnreachableError: B-33d: 1xx が最終の応答として届いた: 101 at classifyStatus (classify.ts:35:12) at #onResult (queue.ts:389:21)` を出してプロセスが終了する。
- 確かめたか: 動かした

### F-02 文書は、最終の応答として届く 1xx(101 など)の扱いを決めていない
- 場所: `spec/SPEC.md` SPEC-30、SPEC-60、SPEC-71、PQ-08、SPEC-47
- 内容: SPEC-30 は 2xx・3xx・4xx・5xx だけ、SPEC-60 は 600〜999 だけを決め、PQ-08 も「200〜999」に限っている。SPEC-71 が到達不能とするのは「3 桁の整数でない状態コード」で、101 は 3 桁なので当たらない。100〜199 が最終の応答として届いたときにどうするか(送り直す失敗か、送り直さない失敗か)はどこにも書かれていない。実装は assumptions.md の A-23(SPEC に無い読み)だけを根拠に「到達不能」としており、F-01 の原因になっている。SPEC-47 の「実行中なら必ず空になる」という理由づけも、この穴があるので成り立たない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: F-01 のとおり 101 は実際に届く(`work/status.ts 101`)。
- 確かめたか: 動かした

### F-03 サーバーが本文を読み終える前に状態行を返すと、本文を送り続けている要求を残したまま試行を終えたとみなす(concurrency 超え・1 項目に複数の要求・onIdle 解決後も要求が開いている)
- 場所: `target/src/transport.ts` 96–109 行(`'response'` で `settle → resolve` するだけで、書き込み中の本文を止めない)、`target/src/queue.ts` 389–403 行・405–413 行(結果を受けたらすぐ枠を空け、次の項目や送り直しを始める)
- 内容: HTTP ではサーバーが本文を読み終える前に応答してよい(早い 200 / 503 / 413 など)。送り手は状態行を受け取った時点で Promise を解決するが、`writeMore` による本文の書き込みはそのまま続く(中断しない)。待ち行列はその時点で試行を終えたとみなし、枠を空けて次の項目を始め、503 なら同じ項目の送り直しを始める。その結果、次のことが起きる。
  1. concurrency: 1 なのに、本文を送っている要求が 3 本同時に開く。SPEC-21、INV-01「本物のサーバーで、同時に開いた要求の最大数を確かめる」に反する。
  2. 1 項目について、503 の送り直しで同じ項目の要求が 3 本同時に開く。SPEC-22d、INV-09 に反する。
  3. `onIdle()` が解決した時点で、要求が 3 本開いたまま本文を送り続けている。INV-05「本物のサーバーで、解決の時点に開いている要求がない」、および brief の「送信中のものもなくなったら解決する」に反する。onIdle の後にプロセスを終えると、本文の途中で切れる。
  
  テストの INV-01 / INV-05(本物の HTTP)は、どれも `respondAfterBody`(本文を読み終えてから応答)しか使わない。さらに `TestServer.openCount` は応答済みの要求を「開いていない」と数えるので、このずれはテストでは見つからない。また、台帳のテスト B-95(`test/ledger-gl.test.ts` 638–663 行)は、`onIdle()` が解決した後に `server.waitFor(… r.bodyComplete)` で本文が届き終わるのを待っている。つまり「onIdle の後も本文を送り続ける」ことを正しい振る舞いとして書いており、INV-05(本物の HTTP)と食い違う。SPEC-68 は「試行が決着した後の出来事は捨てる」とだけ決めていて、決着した後も本文を送り続けてよいか、止めるべきかを決めていない。
- 種類: 文書と実装の違い
- 重さ: 高
- 再現: `work/early.ts`。サーバーは要求を受けるとすぐ `writeHead(status); flushHeaders()` で状態行を返し、本文は 100 ms ごとに少しずつ読む。
  - `node early.ts 200 3 4`(concurrency 1、4 MiB × 3): `20ms open /up/f0 (open=1)` → `22ms done` → `23ms open /up/f1 (open=2)` → `25ms open /up/f2 (open=3)` → `25ms onIdle resolved; server open requests now = 3` → 約 225 ms で 3 本とも閉じる。最後の行は `concurrency=1 maxOpen=3 maxSamePathOpen=1 openAtIdle=3`。
  - `node early.ts 503 1 128`(retries 2、128 MiB × 1): `75ms open /up/f0 (open=1)`、`331ms open /up/f0 (open=2)`、`835ms open /up/f0 (open=3)`、`835ms failed …HTTP 503`、`835ms onIdle resolved; server open requests now = 3`。最後の行は `concurrency=1 maxOpen=3 maxSamePathOpen=3 openAtIdle=3`。
- 確かめたか: 動かした

### F-04 SPEC-67(done の前に sent = total)が SPEC-39 の sent の定義(OS に渡したバイト数)と食い違い、送っていないバイトを「送った」と知らせる
- 場所: `spec/SPEC.md` SPEC-39、SPEC-67、PQ-06。`target/src/queue.ts` 393–397 行
- 内容: SPEC-39 は「sent はその試行で送り出したバイト数(OS に渡した数)」と決めている。一方で SPEC-67 は「成功したとき sent = total をまだ出していなければ、done の前に出す」と決めている。早い 2xx(F-03)では、OS に渡したのが 64 MiB のうち 320 KiB ほどでも `sent = total` の progress が出る。2 つの節は同時には守れない。利用者は、送り終えていない本文を送り終えたと受け取る。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現: `node work/early.ts 200 1 64` の出力: `35ms progress 3274 327680/67108864 (server received so far: 0)` の次が `36ms progress 3274 67108864/67108864 (server received so far: 0)` → `36ms done`。
- 確かめたか: 動かした

### F-05 本文を読まずに早く 4xx を返すサーバーでは、送り直さないはずの 4xx を ECONNRESET として送り直し、failed の error から状態コードが消える(SPEC-75 の決め方の帰結)
- 場所: `spec/SPEC.md` SPEC-75(第 9 節 #2 で追加)、SPEC-30、SPEC-38。`target/src/transport.ts` 90–95 行
- 内容: 大きな本文で、サーバーが本文を読まずに 413 / 401 などを返して接続を閉じると(よくある振る舞い)、クライアントには ECONNRESET だけが届く。SPEC-75 によりこれは「通信の失敗」として送り直され、使い切ると failed の error は `read ECONNRESET` になる。SPEC-30 は 413 などを送り直さないと決め、SPEC-38 は状態コードを error に含めると決めているのに、本文が大きいときにはどちらも守られない。結果は本文の大きさで変わる(10 バイトなら 413、5 MB なら ECONNRESET)。第 9 節 #2 では、この食い違いはテストの期待を変えることで片づけられており、`Expect: 100-continue` を使うなどの別の案は検討されていない。
- 種類: その他(仕様の決め方の問題)
- 重さ: 中
- 再現: `work/status.ts early413 <size>`(サーバーは本文を読まずにすぐ `writeHead(413).end()`。retries 1)
  - 10 B: `failed HttpStatusError … HTTP 413 Payload Too Large {"status":413}` / `attempts = 1`
  - 5,000,000 B: `failed Error ECONNRESET read ECONNRESET undefined` / `attempts = 2`
  - 50,000,000 B の 413 と 503 も同じく ECONNRESET、attempts = 2
- 確かめたか: 動かした

### F-06 SPEC が根拠として引く文書(ledger.md・questions.md・questions-2.md・assumptions.md)が成果物になく、`npm test` が失敗する
- 場所: `spec/SPEC.md` 冒頭の「関連文書」・第 6 節末尾(T-1 / T-2 は ledger.md にある)・第 8 節。`target/test/traceability.test.ts` 7 行・29 行・42 行
- 内容: SPEC は ledger.md(分岐台帳、表 T-1 / T-2)、questions.md、questions-2.md、assumptions.md を引いており、A-xx・Q-xx・B-xx・T-2 の J1〜J6 / F2・F9・F12 などの意味はそちらにしかない。しかし target には SPEC.md しかない。そのため、`npm test` では traceability の 3 件が `ENOENT: … target\ledger.md` で必ず失敗する。SPEC-04「テストは npm test で動く」は成果物の形では満たされていない。また、SPEC の多くの項目(読み A-xx、決定の選択肢 A/B/C、表 T-2)は、渡された文書からは確かめられない。
- 種類: その他(成果物の欠落)
- 重さ: 中
- 再現: `npm test`(target の中)の結果: `# pass 173 / # fail 4`。そのうち 3 件は `not ok 174 台帳(ledger.md 第 2 節)…`、`not ok 175 台帳に仕様未定義の行が残っていない`、`not ok 177 src の分岐のコメントが引く台帳の ID は…`(error: `ENOENT … ledger.md`)。残りの 1 件は F-07。`node --test` だけを 3 回動かした結果も、3 回とも同じ 3 件が失敗した。
- 確かめたか: 動かした

### F-07 本物の HTTP を使う性質テスト(P-01・PQ-09)は、乱数の name が重なると到着数を数え違えて時々落ちる
- 場所: `target/test/properties-inv-p.test.ts` 252–267 行(P-01 本物の HTTP)、`target/test/properties-pq.test.ts` 240–258 行(PQ-09)
- 内容: name を `p01-${n}` / `pq09-${n}`(n は `fc.integer({min:0,max:1e9})`)で作り、サーバーの記録全体から `server.arrivals('/up/' + name)` で到着数を数えている。fast-check の整数は小さい値に偏るので、6 回(PQ-09 は 5 回)の実行の中で同じ n が出ることがある。そのときは前の実行の到着も数えてしまい、`retries + 1` と合わずに落ちる。実装の誤りではなく、テストの誤りである。npm test の結果が回によって変わる。
- 種類: バグ(テスト)
- 重さ: 中
- 再現: `npm test` の 1 回目で `not ok 137 - P-01: 本物の HTTP で接続を壊し続けると retries + 1 回でやめる`、`Counterexample: [0,15]`(seed -1764169997)。`work/p01seed.mjs` でこの seed の入力列を出すと `[[1,432671084],[2,589522424],[0,282874122],[1,23911778],[1,15],[1,15]]` で、5 回目と 6 回目が同じ n=15 だった。6 回の入力で n が重なる割合は `126/2000`(約 6%)。`work/repeat.mjs` で P-01 だけを 15 回動かすと `fails=1`(同じ Counterexample [0,15])。同じ条件で、実装を直接動かす `work/p01.ts`(name は毎回別)では、200 回とも到着数は retries + 1 だった。
- 確かめたか: 動かした

### F-08 error の message に endpoint の資格情報(user:password)がそのまま入る
- 場所: `target/src/errors.ts` 17 行(HttpStatusError)、`target/src/transport.ts` 69 行(TimeoutError)・76 行(AbortError)
- 内容: message に `url.href` をそのまま入れているので、endpoint が `http://user:secret@host/…` の形だと、failed の error.message に資格情報が平文で入る。failed の error はログに出されることが多い。SPEC-35 は userinfo 付きの endpoint を禁じていない(資格情報の扱いは文書が決めていない)。
- 種類: その他(安全性)
- 重さ: 低
- 再現: `work/timeout.ts`(endpoint `http://user:s3cret@127.0.0.1:…/up`)の出力: `failed name=TimeoutError message=PUT http://user:s3cret@127.0.0.1:51316/up/f timed out after 300 ms of inactivity`、`failed name=HttpStatusError message=PUT http://user:s3cret@127.0.0.1:51341/up/f failed: HTTP 401 Unauthorized`
- 確かめたか: 動かした

### F-09 時間切れの時計は 64 KiB を渡し終えたときにしか戻らず、本文が流れ続けていても時間切れになる
- 場所: `spec/SPEC.md` SPEC-32。`target/src/transport.ts` 62–65 行・117–124 行
- 内容: SPEC-32 は「送り出しも受け取りも 30 秒進まなければ時間切れ」と決めている。実装は、1 区切り(64 KiB)の書き込みが終わったとき(write のコールバック)にしか時計を戻さない。1 区切りを OS に渡し終えるのに 30 秒より長くかかる回線(約 2.2 KB/s 未満)では、バイトが流れ続けていても TimeoutError になり、送り直しても同じように失敗する。文書の「進まなければ」と、実装の「1 区切りを渡し終えなければ」が食い違っている。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/granularity.ts`。既定の値を縮めて、chunkSize 4 MiB・idleTimeout 300 ms にした。サーバーは 50 ms ごとに 32 KiB ずつ、途切れずに読む。出力: `320ms rejected TimeoutError … timed out after 300 ms of inactivity`。このときのサーバーの受信量は `71:32768 123:65536 174:98304 224:131072 275:163840`(ms:バイト)で、受信は止まっていなかった。
- 確かめたか: 動かした

### F-10 Uint8Array かどうかを Symbol.toStringTag で判定しているので、偽装した DataView を受け付けて本文が黙って 0 バイトになり、独自の toStringTag を持つ Uint8Array の派生は受け付けない
- 場所: `target/src/validate.ts` 151–153 行(`isUint8Array`)、`target/src/queue.ts` 144 行(`new Uint8Array(resolved.data)`)
- 内容: `ArrayBuffer.isView(v) && Object.prototype.toString.call(v) === '[object Uint8Array]'` は、`Symbol.toStringTag` を上書きした値に左右される。(a) toStringTag を `'Uint8Array'` にした 8 バイトの DataView が検査を通り、複製の `new Uint8Array(dataView)` で 0 バイトになって、空の本文が送られる(エラーにならない)。(b) `class X extends Uint8Array { get [Symbol.toStringTag]() { return 'X' } }` は Uint8Array の派生なのに TypeError になる。SPEC-36 の「data は Uint8Array(派生を含む)」から、どちらも外れている。
- 種類: バグ
- 重さ: 低
- 再現: `work/validate.ts` の出力: `add DataView(8 bytes) disguised with toStringTag -> OK d770d6b2-…`、送り手が受けた本文: `http://h.test/up/dv body=0`。`add Uint8Array subclass with own toStringTag -> TypeError: file.data must be a Uint8Array`
- 確かめたか: 動かした

### F-11 PQ-21「送信中 + 再送待ち = min(concurrency, 終わっていない項目の数)」は、SPEC-44(同じ name は前が終わるまで始めない)と両立しない
- 場所: `spec/SPEC.md` PQ-21、SPEC-44、SPEC-51。`target/test/properties-pq.test.ts` 557–573 行
- 内容: 同じ name の項目が 2 つあり concurrency が 2 のとき、SPEC-44 により送信中は 1 つだけになる。PQ-21 の式では 2 になるはずで、性質として書かれた式は成り立たない。テストは `uniqueNames: true` で同じ name を除いてから確かめているが、SPEC の PQ-21 にはその条件が書かれていない。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `work/logic.ts` [1] の出力: `concurrency=2, 同名 2 件: 送信中 = 1(PQ-21 の式では min(2,2)=2)`
- 確かめたか: 動かした

### F-12 状態とイベントの表 T-1 の状態の定義が、用語の定義と合わない
- 場所: `spec/SPEC.md` 第 6 節「用語」(待ち)、第 7.5 節の T-1 の表、`target/test/model.test.ts` 52–60 行
- 内容: (1) S4 は「停止中・送信中なし・待ちあり」だが、用語の「待ち」は「まだ一度も試行を始めていない項目」で、再送待ちを含まない。そうすると「停止中で、送信中も待ちもなく、再送待ちだけがある」状態は、S1〜S5 のどれにも当たらない(S5 は「空」なので、再送待ちがあれば当たらない)。それなのに表は S4 × E8(再送待ち満了)を PQ-10 としていて、S4 が再送待ちを含むことを前提にしている。モデルの `t1State` も、再送待ちを含む「終わっていない項目あり」を S4 としている。(2) S5 × E5 の「P-07 に準じる」は、P-07 が「実行中の resume は何も変えない」なので、停止中から実行中に変わる S5 × E5 には当てはまらない。(3) 7.5 は「コマンドは T-1 のイベント E1〜E10 に当たる」と書くが、挙げているコマンドには「進み」があり、それに当たる E の列がない。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 未確認(文書と model.test.ts を読んで照らし合わせた)
- 確かめたか: 読んだだけ

### F-13 同じ name の項目を大量に add すると、add 1 回ごとに待ち全体をなめるので、時間が件数の 2 乗で増える
- 場所: `target/src/queue.ts` 254–302 行(`#pump` → `#takeStartable` が、呼ばれるたびに busyNames を作り直し、待ちを先頭から全部なめる)
- 内容: 同じ name の先行が送信中で、枠が空いているあいだは、add のたびに `#takeStartable` が待ち全体(全部が同じ name なので止まっている)をなめる。SPEC-53 は「長さに上限を置かない」、PQ-23 は「1 万件以上の add が通る」としているが、同じ name では件数の 2 乗の時間になる。終わるたびの `#pump` でも同じことが起きる。
- 種類: その他(性能)
- 重さ: 低
- 再現: `work/perf.ts`(応答しない偽の送り手、concurrency 2)の出力: `n=10000: 同名 218 ms, 別名 16 ms`、`n=20000: 同名 756 ms, 別名 24 ms`、`n=40000: 同名 3253 ms, 別名 57 ms`
- 確かめたか: 動かした

### F-14 イベントの payload は 1 つのオブジェクトを全部のリスナーで共有し、先のリスナーが書き換えると後のリスナーに見える
- 場所: `target/src/queue.ts` 502–515 行(`#deliver`)、`spec/SPEC.md` SPEC-49・SPEC-50
- 内容: 同じ `delivery.payload` を、登録された順にすべてのリスナーへ渡している。あるリスナーが `e.sent` などを書き換えると、後のリスナーは書き換えた後の値を受け取る。リスナーどうしを独立させるのか(凍結や複製をするか)は、文書が決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/logic.ts` [7] の出力: `2 番目のリスナーが見た sent: 999(1 番目が書き換え)`(実際の値は 0)
- 確かめたか: 動かした

### F-15 SPEC の「状態: 確定」と第 9 節の「実装の誤りは、テストでは見つからなかった」が、中身の裏づけより強い
- 場所: `spec/SPEC.md` 冒頭の「状態」、第 5 節(SPEC-60〜SPEC-75 の出典「決定 Q2-xx … 作業の決まりに従って採用した既定案」)、第 9 節の前書き
- 内容: 状態は「確定」だが、SPEC-60〜SPEC-75 の 16 項目は人が決めたものではなく、作り手が既定案を採用したものである(第 0 節の印の説明による)。その中には、送り直さないはずの失敗を送り直す SPEC-75(F-05)や、1xx を扱わないまま残した SPEC-71(F-02)のように、振る舞いを大きく左右するものがある。第 9 節は「実装の誤りは、テストでは見つからなかった」と書くが、テストの道具立てが早い応答・101 応答などを扱っていないためで、F-01・F-03 のような実装の問題は残っている。人の確認が要る項目を「確定」として示している。
- 種類: その他(文書の位置づけ)
- 重さ: 低
- 再現: 未確認(文書を読んだ。F-01・F-03 の再現が根拠)
- 確かめたか: 読んだだけ

### F-16 テストのコメントが、古い節番号で SPEC を引いている
- 場所: `target/test/properties-inv-p.test.ts` 1 行(「SPEC.md 6.2 の不変条件(INV)と 6.3 の遷移の性質(P)」)
- 内容: SPEC 版 0.2 では、不変条件は 7.2、遷移の性質は 7.3 にある(第 6 節は「用語」)。第 9 節 #6 によれば、版 0.1 から節の番号が変わったのに、コメントが直されていない。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認(読んだ)
- 確かめたか: 読んだだけ

---

## 追加の一巡(2026-12-18T00:40:27.838Z から)

前の F-01〜F-16 の判定は変えていない。前の指摘に関わる補足は、この節の最後の「前の記述への補足」にまとめた。

### F-17 早い 2xx 応答のとき、同じ name の項目が同じ URL へ同時に PUT される(SPEC-44・PQ-12 に反する)
- 場所: `target/src/transport.ts` 96–109 行、`target/src/queue.ts` 283–302 行(`#takeStartable` は #active にある name だけを見る)、`spec/SPEC.md` SPEC-44・PQ-12
- 内容: F-03 と同じ原因で起きる。早い 2xx で前の項目が done になると、#active から外れて、同じ name の次の項目がすぐ始まる。しかし前の項目の本文はまだ同じ URL へ送られ続けている。そのため、同じ URL への PUT が 2 本同時に開く。SPEC-44 が「同じ name の前の項目が終わるまで始めない」と決めた目的は、同じ送り先への書き込みが重なって add の順が崩れるのを防ぐことと読めるが、実際の通信では守られていない。サーバー側で本文を読み終える順によっては、後の内容を前の内容で上書きしうる。PQ-12 のテスト(`test/properties-pq.test.ts` 303–319 行)は偽の送り手だけで、送り手が決着した時点で要求も終わるという前提で確かめている。F-03 は concurrency・1 項目 1 要求・onIdle の性質についての指摘で、こちらは「同じ name を同時に送らない」性質についての指摘なので、別の件として書いた。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `node work/early.ts 200 2 64 same`(64 MiB の項目 2 件を同じ name `same` で add、concurrency 1。サーバーは状態行を先に返し、本文はゆっくり読む)の出力: `53ms open /up/same (open=1)` → `56ms done 90d7` → `57ms open /up/same (open=2)` → `57ms done 0a1c` → `58ms onIdle resolved; server open requests now = 2`。最後の行は `concurrency=1 maxOpen=2 maxSamePathOpen=2 openAtIdle=2`。
- 確かめたか: 動かした

### F-18 テストは Node 22.18 以降でしか動かない(型除去が既定で有効な版)。それより前の Node 22 では npm test が動かないが、文書と package.json は「Node 22」「>=22」としている
- 場所: `spec/SPEC.md` SPEC-01・SPEC-04・第 8 節末尾(「テストは TypeScript のまま Node 22 の型除去で動く」)、`target/package.json` の `engines`(`>=22`)と `scripts.test`
- 内容: `npm test` は `node --test "test/**/*.test.ts"` で .ts をそのまま動かす。.ts を直接動かせるのは、型除去が既定で有効になっている Node 22.18 以降だけである。22.6〜22.17 ではフラグが要り、22.0〜22.5 には型除去がない。SPEC-01 は「Node 22 で動く」、engines は `>=22` としているので、範囲の前の方の Node 22 では SPEC-04 が満たされない。なお、dist(実行時のコード)は型除去がなくても動く。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 手元には Node v22.23.4 しかないので、型除去を切る `--no-experimental-strip-types` で前の版の既定を真似た。`node --no-experimental-strip-types --test test/traceability.test.ts` → `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts" … # pass 0`。同じフラグで `import('./dist/index.js')` は `dist OK [ 'createUploadQueue' ]`。
- 確かめたか: 動かした(版の違いはフラグで真似た。22.18 より前の Node そのものでは確かめていない)

### F-19 Retry-After を見るかどうかを文書が決めておらず、実装は 429 / 503 の Retry-After を無視する
- 場所: `spec/SPEC.md` SPEC-30・SPEC-33、`target/src/queue.ts` 405–413 行、`target/src/transport.ts` 16–19 行(TransportResponse は status と statusText しか持たない)
- 内容: SPEC-30 は 429・503 を送り直すと決め、SPEC-33 は待ち時間を 250 ms × 2^(n−1) に固定している。サーバーが `Retry-After` で「何秒待て」と示したときにそれを見るかどうかは、文書に書かれていない(質問にもなっていない)。実装は応答ヘッダーを読まないので、`Retry-After: 5` が付いていても 250 ms と 500 ms の間隔で送り直し、retries を早く使い切る。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/retry-after.ts`(サーバーは `Retry-After: 5` を付けて 429 を 2 回返し、3 回目に 200)の出力: `到着の時刻(ms): 17, 274, 776` → `done`。
- 確かめたか: 動かした

### F-20 SPEC-40 と PQ-03 の「取消で枠が空けば次を始める」に条件が書かれておらず、一時停止中は始めない(SPEC-23)のとどちらが優先するのかが文書から読めない
- 場所: `spec/SPEC.md` SPEC-40(「取り消した時点で枠を空け、次を始める」)、PQ-03(「取消で枠が空けば次の項目が始まる」)、SPEC-23
- 内容: SPEC-40 と PQ-03 は、一時停止中かどうかを分けずに「次を始める」と書いている。一方で SPEC-23 は「pause() の後は新しい送信を始めない」と決めている。実装は SPEC-23 を優先して、一時停止中の取消では次を始めない。これ自体は妥当だが、文書どうしでは食い違っている。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `work/logic.ts` [3] の出力: `満了済みを cancel 後: pending=0(停止中なので b は始まらないはず)`(枠は空いたが、b は始まらない)
- 確かめたか: 動かした

### F-21 モデルベーステストのモデルは 1xx を「送り直さない失敗」として扱い、実装は「到達不能」として扱う。テストの状態コードに 1xx がないので、この食い違いは表に出ない
- 場所: `target/test/model.test.ts` 113–124 行(`classify`: 2xx と送り直す失敗に当たらないものは、すべて `'fatal'`)、`target/test/helpers/scenario.ts` 20 行(`STATUSES` に 1xx がない)、`target/src/classify.ts` 33–35 行
- 内容: SPEC 7.5 によれば、モデルは「仕様を書き下したもの」である。そのモデルでは、1xx は送り直さない失敗(failed)になる。実装は 1xx を到達不能の assert として扱い、F-01 のとおりプロセスを落とす。同じ仕様についての 2 つの読みが食い違っているが、乱数の操作列が使う 14 種の状態コードに 1xx が入っていないので、モデルベーステストでは見つからない。F-02(文書が 1xx を決めていない)の具体的な表れでもある。
- 種類: 文書と実装の違い(テストのモデルと実装の違い)
- 重さ: 低
- 再現: 未確認(model.test.ts、scenario.ts、classify.ts を読んで照らし合わせた。実装が 101 で投げることは F-01 で動かして確かめた)
- 確かめたか: 読んだだけ

### 前の記述への補足(判定は変えていない)
- viewpoints.md の V-06 の「問題がなかった所」には、同じ name の後の項目を止めることを「偽の送り手で見る限り」問題なしと書いた。この判定は偽の送り手についてのもので、変えていない。本物の通信では、早い 2xx のときに守られない。それを F-17 として足した。
- F-03 の「内容」にある「1 項目について、503 の送り直しで同じ項目の要求が 3 本同時に開く」は、同じ項目の話である。別の項目で同じ name のものが重なる場合は、F-17 で扱う。
- 追加の一巡の終わり: 2026-12-18T00:42:36.754Z(`node -e "console.log(new Date().toISOString())"` で記録した。最初に書いた「00:44:10Z」は時刻を測る前に入れた見込みの値で、実際の時刻と違っていたので直した)

---

## 3 巡目(2026-12-18T00:43:13.993Z から)

前の F-01〜F-21 の判定は変えていない。

### F-22 状態行の数字が「099」「000」のとき、別の到達不能の assert(B-33f)が働き、F-01 と同じようにプロセスが落ちるか、onIdle が解決しなくなる
- 場所: `target/src/classify.ts` 27–29 行(`status < 100` → `unreachable('B-33f…')`)、`target/src/transport.ts` 103 行(`incoming.statusCode ?? 0`)、`spec/SPEC.md` SPEC-71
- 内容: SPEC-71 は「3 桁の整数でない状態コードは到達不能(assert)」と決めている。しかし Node の HTTP パーサーは、状態行の `099` や `000` を「3 桁の数字」として受け付け、`statusCode` を 99 / 0 として `'response'` を出す。これが `classifyStatus` の `status < 100` に当たり、`UnreachableError` が投げられる。そこから先は F-01 と同じ道をたどり、未処理の reject になる。既定ではプロセスが終わり、受けていても項目は送信中のまま残り、onIdle が解決しない。壊れたサーバーや悪意のあるサーバーが 1 行返すだけで起きるので、「到達不能」ではない。一方、`abc`・`1000`・`2000` はパーサーが `HPE_INVALID_STATUS` で弾くので、通信の失敗として送り直され、正しく failed になる。F-01 とは働く分岐(B-33d と B-33f)も、根拠の節(A-23 と SPEC-71)も違うので、別の件として書いた。
- 種類: バグ
- 重さ: 高
- 再現: `work/rawstatus.ts`(node:http のサーバーで、本文を読み終えた後に `req.socket.write('HTTP/1.1 <code> X\r\ncontent-length: 0\r\nconnection: close\r\n\r\n')`。retries 1)の出力:
  - `UNHANDLED REJECTION: UnreachableError B-33f: 状態コードが 3 桁の整数でない: 99` / `status line "099": onIdle NOT resolved within 3s; attempts=1;`
  - `UNHANDLED REJECTION: UnreachableError B-33f: 状態コードが 3 桁の整数でない: 0` / `status line "000": onIdle NOT resolved within 3s; attempts=1;`
  - `status line "abc": onIdle resolved; attempts=2; failed Error HPE_INVALID_STATUS Parse Error: Invalid status code`(1000・2000 も同じく、attempts=2 で failed)
- 確かめたか: 動かした

### F-23 102 Processing などの途中の応答を受け取り続けていても、時間切れになる(SPEC-32「受け取りも…進まなければ」と違う)
- 場所: `target/src/transport.ts` 62–65 行・96–109 行(時計を戻すのは書き込みの完了だけで、`'information'` を見ていない)、`spec/SPEC.md` SPEC-32
- 内容: SPEC-32 は「送り出しも受け取りも 30 秒進まなければ時間切れ」としている。本文を送り終えた後、サーバーが大きなファイルを処理しながら 102 Processing を送り続けても、送り手はこれを受け取りの進みとして数えない。そのため、送り終えてから 30 秒たつと TimeoutError になり、同じ大きな本文を最初から送り直す。処理に 30 秒以上かかるサーバーでは、retries を使い切るまでこれを繰り返す。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `work/processing.ts`(idleTimeout を 300 ms に縮めた。サーバーは本文を読み終えた後、100 ms ごとに `res.writeProcessing()` を送り、1 秒後に 200 を返す)の出力: `317ms rejected TimeoutError: PUT http://127.0.0.1:63559/up/x timed out after 300 ms of inactivity`、`サーバーが 102 を送った時刻(ms): 118, 218`
- 確かめたか: 動かした

- 3 巡目の終わり: 2026-12-18T00:45:19.815Z(`node -e "console.log(new Date().toISOString())"` で記録した)
