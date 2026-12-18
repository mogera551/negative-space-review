# 観点の記録(viewpoints)

確かめのコードはすべて `work/` にあります。`work/lib.mjs` は共通の道具(偽のサーバー、生のソケットのサーバー、記録)で、`target/dist/index.js` を読み込みます。

### V-01 成果物の形(ビルド、テスト、入口、依存)
- 見た所: brief.md の成果物の行、SPEC.md §1(SPEC-01〜SPEC-04)、`target/package.json`、`tsconfig.json`、`tsconfig.test.json`、`src/index.ts`、`test/ledger-coverage.test.ts`
- 動かしたこと: `npm run build`(成功)、`npm test`(150 件中 149 件成功、1 件失敗)。`dist` と `build-test/src` の .js を `diff -r` で比べた(.d.ts のほかは同じ)。`spec/SPEC.md` と `target/SPEC.md` を diff で比べた(同じ)。
- 問題がなかった所: ESM(`"type": "module"`)、入口 `dist/index.js`、実行時の依存なし(import は `node:buffer` だけ)、Node 22(v22.23.4)で動く。dist は src と食い違っていない(注: 元の dist を写す前に `npm run build` を動かしたので、渡された時点の dist と直接は比べていない。dist の時刻は src の最後の変更と同じ 09:07 だった)。
- 出た指摘: F-05

### V-02 文書の完全さ(参照している文書、出典)
- 見た所: SPEC.md の冒頭、「出典の記法」、各項目の [決まり]、[補 A-xx]、[決定 Q-xx]、[既定 Q2-xx]。`target/` の中のファイルの一覧
- 動かしたこと: なし(ファイルの一覧を見た)
- 問題がなかった所: [依頼] と付いた項目は brief.md に対応する記述がある(fetch、4 フィールド、自動の再接続、retry、Last-Event-ID、close() と signal、API の形)。
- 出た指摘: F-06

### V-03 文書どうしの整合(brief と SPEC、SPEC の中の節どうし)
- 見た所: brief.md 全体、SPEC-12〜SPEC-19、SPEC-24〜SPEC-27、SPEC-40〜SPEC-47、SPEC-55、SPEC-60 の表
- 動かしたこと: `work/t9-spec19.mjs`(閉じる失敗と再接続する失敗で、'error' のリスナーの中の close() の効き方を比べた)、`work/t4-stream.mjs`(ステータスごとの 'error' の中の readyState)
- 問題がなかった所: SPEC-24 の表と SPEC-60 の表(kind、status、willRetry)が一致する。SPEC-22 と SPEC-34(readyState)、SPEC-26 の表と SPEC-12(id の扱い)、SPEC-55 と SPEC-56 と SPEC-57 は互いに矛盾しない。brief の API の形と SPEC §2 は一致する。
- 出た指摘: F-07、F-08

### V-04 生成時の引数の検査(SPEC-10、SPEC-18)
- 見た所: SPEC-10、SPEC-18、`src/stream.ts` `parseArguments`
- 動かしたこと: `work/t2-args.mjs`。url(数値、相対、ftp:、資格情報つき)、options(null、関数、配列)、headers(null、文字列、長さ 1 の組)、retryMs(-0、2147483647、2147483648、NaN、`new Number(5)`、5n)、signal(`{}`、null)
- 問題がなかった所: 表にある条件はすべて、決められた例外(TypeError / RangeError)を同期に投げる。retryMs の境界(0、2147483647 は通り、2147483648 は RangeError)。`-0` は受け付ける(0 と同じで問題ない)。URL と Headers は写しを取る(`work/t7-cut.mjs` の 6 で、後から書き換えても元の値が送られることを確認)。
- 出た指摘: F-03、F-10

### V-05 fetch が拒む入力と、「ネットワークの理由」の区別(SPEC-30)
- 見た所: SPEC-18、SPEC-26、SPEC-27、SPEC-30、SPEC-54、`src/policy.ts` `encodeLastEventId`・`buildRequestHeaders`、`src/stream.ts` `#run` の fetch の catch
- 動かしたこと: `work/t1-control-id.mjs`(id に U+0001 / U+007F / U+000B、利用者の headers に制御文字の値・Connection・Transfer-Encoding・Host・Expect)、`work/t2-args.mjs`(資格情報つき URL)
- 問題がなかった所: `Connection: close` と `Host` は送れて、ふつうに動く。NUL、CR、LF は id にもヘッダーにも入らない(SPEC-54 と Headers の検査)。
- 出た指摘: F-01、F-02、F-03

### V-06 応答の検査(ステータス、Content-Type、本文の捨て方)
- 見た所: SPEC-21、SPEC-24、SPEC-25、SPEC-29、`src/policy.ts` `classifyStatus`・`isEventStreamContentType`、`src/stream.ts` `discardBody`
- 動かしたこと: `work/t4-stream.mjs`(200、201、204、205、301(Location なし)、304、400、404、408、429、500、503、599 と、Content-Type の 6 種)、`work/t10-misc.mjs`(Content-Type が 2 行)
- 問題がなかった所: ステータスの扱いは SPEC-24 の表のとおり(閉じるものは error→close で state は closed、再接続するものは error を繰り返す)。大文字小文字、前後の空白、パラメーター付きは受け入れ、`text/event-streamx` と引用符付きは閉じる。テストの B-19 で cancel の reject が未処理にならないことも確かめられている。
- 出た指摘: F-09

### V-07 リクエストのヘッダー(Accept、Last-Event-ID の表と符号化)
- 見た所: SPEC-26、SPEC-27、SPEC-33、`src/policy.ts`
- 動かしたこと: `work/t4-stream.mjs` の 2(生のソケットで 2 回目のリクエストのバイト列を見た。id が「あ」「 sp 」「é」「タブ」「空白 2 つ」、利用者の Last-Event-ID 'user' あり)、`work/t7-cut.mjs`(Accept と Cache-Control)
- 問題がなかった所: 「あ」は E3 81 82、「é」は C3 A9 の UTF-8 バイトで届く。前後の空白は fetch が取り除く(SPEC-27 で受け入れ済み)。空白とタブだけの id は利用者の値も含めて送らない(SPEC-26 の表どおり)。Accept は `text/event-stream`、Cache-Control は付かない。
- 出た指摘: なし(送れない値は F-01)

### V-08 再接続(間隔、retry、持ち越し、接続先、同時接続)
- 見た所: SPEC-20、SPEC-23、SPEC-30〜SPEC-36、SPEC-57、`src/stream.ts` `#failAndRetry`・`#onReconnectTimer`
- 動かしたこと: `work/t4-stream.mjs` の 1(302 のリダイレクトの後の再接続先)、`work/t7-cut.mjs`(chunked の途中でソケットを壊す、retry 0 で回して同時接続数、gzip)、`work/t11-concurrency.mjs`・`work/t12-concurrency-proc.mjs`(本文を送り続ける 503 を retry 0 で回す。同じプロセスでは見かけ上 2 本になったが、サーバーを別プロセスにすると 0ms / 1ms / 20ms のどれでも最大 1 本)
- 問題がなかった所: 再接続は元の url(/start)に行く。途中で切れたイベント(空行なし)は配信せず、Last-Event-ID は最後に配信した id(1)。id 行のないイベントは前の id を引き継ぐ。同時接続は 1 本。切断の kind は、読み取りの失敗が 'network'、正常な終わりが 'end'。
- 出た指摘: なし

### V-09 タイムアウトと長い無通信(SPEC-28)
- 見た所: SPEC-28、`src/stream.ts` 360 行、`test/connect.test.ts` B-15、`test/receive.test.ts` B-25
- 動かしたこと: `work/t6-idle.mjs` を 330 秒動かした(ヘッダーの後に無通信、ヘッダーも返さない、の 2 本)。出力は `work/t6-idle.out.txt`
- 問題がなかった所: 300 秒より短い無通信では何も起きない(テストの範囲)。
- 出た指摘: F-04

### V-10 終了(close()、signal、'close' の回数、資源の後始末)
- 見た所: SPEC-40〜SPEC-47、`src/stream.ts` `close`・`#onAbort`・`#toClosed`・`#failAndClose`
- 動かしたこと: `work/t5-close.mjs`(中止済みの signal、接続中・受信中・再接続待ちでの abort、close の中の close()、'close' の後の on()、閉じる失敗の 'error' の中で on('close'))、`work/t8-exit.mjs`(子プロセスで、各状態で close() した後にプロセスが終わるか)、`work/t10-misc.mjs`(1 つの signal を 20 本で共有)、`work/t14-abort-listener.mjs`('message' のリスナーの中で signal を中止、`AbortSignal.timeout(80)`)
- 問題がなかった所: リスナーの中の signal の中止は close() と同じ(残りのイベントと retry 行を処理せず、'close' を 1 回、再接続なし)。`AbortSignal.timeout` で再接続の繰り返しが止まる。中止済みの signal では接続せず、'close' は次のマイクロタスクで 1 回。同期の close() を足しても 1 回。各状態の abort は 'error' を出さず 'close' を 1 回。close() の後、プロセスは 73〜176ms で終わる(ソケットもタイマーも残らない)。共有した signal でも全部閉じ、警告は出ない。
- 出た指摘: なし(SPEC-45 と SPEC-46 の文の矛盾は F-07)

### V-11 リスナー(登録、順序、例外、配信の途中の close())
- 見た所: SPEC-11、SPEC-12、SPEC-19、SPEC-45、`src/listeners.ts`、`src/stream.ts` `#emit`
- 動かしたこと: `work/t5-close.mjs` の 5、6(同じ関数の 2 回登録、配信の途中の登録、凍結、同期の例外と async の reject)、`work/t4-stream.mjs` の 3、4、`work/t7-cut.mjs` の 4、5('open' の中の close())、`work/t9-spec19.mjs`
- 問題がなかった所: 同じ関数は 1 回だけ。途中で登録したものは次から。例外と reject は uncaughtException に回り、ほかのリスナーと読み取りは続く。'message' の中の close() で同じチャンクの残りと retry 行は処理しない。'open' の中の close() で読み取りを始めない。
- 出た指摘: F-08

### V-12 イベントストリームの解釈(SPEC-50〜SPEC-58)
- 見た所: SPEC-50〜SPEC-58、`src/parser.ts`
- 動かしたこと: `work/t3-parser.mjs`(解析器を直接動かす。BOM が分かれる・2 回目の BOM・CR と LF が分かれる・CR と多バイト文字と LF が分かれる・CR だけ・長さ 0 のチャンク・NUL を含む id・retry の変種(2 つの空白、3a、空、巨大な桁、全角数字)・空の data・event の空でのリセット・終わりの未完のイベント・不正な UTF-8・前の接続の id の引き継ぎ)、`work/t13-parser-perf.mjs`(1 バイトずつのチャンクで長い行と多数の data 行。時間は n に比例)、`work/t10-misc.mjs`(8MB の 1 行、10 万イベント)
- 問題がなかった所: すべて WHATWG の手順と SPEC のとおり。先頭の BOM だけ取り除き、2 つ目は残す(フィールド名の一部になり無視される)。retry は ASCII 数字だけを受け、2147483647 で頭打ち。行の長さは上限なしで、時間は線形。
- 出た指摘: なし

### V-13 エラーのオブジェクト(EventStreamError)
- 見た所: SPEC-13、SPEC-60、SPEC-61、`src/errors.ts`
- 動かしたこと: `work/t2-args.mjs`(name、stack の 1 行目、String(e)、自分のプロパティ、cause と status の有無)、`work/t1`・`t4`・`t7` で各 kind の 'error' を観察
- 問題がなかった所: `name` は 'EventStreamError'、stack の 1 行目も `EventStreamError: ...`。kind 'end' は cause も status も持たない。network は cause を持つ。content-type の status は 200。
- 出た指摘: F-12

### V-14 型の宣言と公開 API
- 見た所: SPEC §2、`src/index.ts`、`dist/*.d.ts`
- 動かしたこと: `work/tscheck/check.ts` を `tsc --noEmit --strict` で検査
- 問題がなかった所: 文字列リテラルの名前では、名前とリスナーの型の組が正しく検査される('open' に引数ありのリスナーを渡すとエラー)。'message' の `ev.id` は `string | undefined`。async のリスナーも受け付ける。
- 出た指摘: F-11、F-12

### V-15 テストの確かさ
- 見た所: `test/*.test.ts`、`test/helpers.ts`、`test/fixtures/*.ts`
- 動かしたこと: `npm test`
- 問題がなかった所: 台帳の B-xx ごとに、偽のサーバーでの振る舞いのテストがあり、ほとんどは仕様の文と一致する。到達不能の assert も子プロセスで確かめている。
- 出た指摘: F-05(台帳がなくて失敗)、F-04(B-15 と B-25 は短い時間しか待たず、SPEC-28 の主張を確かめられない)

### V-16 速さと大きな入力(SPEC-58)
- 見た所: SPEC-58、`src/parser.ts` `#pushText`
- 動かしたこと: `work/t10-misc.mjs`(8MB の 1 行を 16KB ずつ: 56ms、10 万イベントを 1 チャンク: 32ms)、`work/t13-parser-perf.mjs`(1 バイトずつ 10 万 / 40 万バイト: 20ms / 70ms)
- 問題がなかった所: 二乗の時間にならない。メモリの上限がないことは SPEC-58 で注意として書かれている。
- 出た指摘: なし

---

## 追加の一巡(2026-12-18T00:40:46.702Z〜2026-12-18T00:42:16.522Z)

上の V-01〜V-16 の判定は書き換えていません。

### V-17 解析器のテストの中身と仕様の照合(1 巡目で開かなかった `test/parser.test.ts`)
- 見た所: `test/parser.test.ts` の全体、SPEC-50〜SPEC-58
- 動かしたこと: `work/t16-retry-unterminated.mjs`(B-34b が正としている「空行なしの retry の反映」を、接続を通して確かめた)
- 問題がなかった所: B-27〜B-53 の期待値は、WHATWG の手順と SPEC-53〜SPEC-55 に合う(BOM、CR と LF、コメント、名前の完全一致、retry の数字の判定、2147483647 で頭打ち、data が空のときの id の更新)。
- 出た指摘: F-14

### V-18 EventSource との使い心地の違い(リスナーの this)
- 見た所: brief(「EventSource に近い使い心地」)、SPEC-11、SPEC-19、`src/listeners.ts` `invokeListener`
- 動かしたこと: `work/t15-this-keepalive.mjs` の (1)
- 問題がなかった所: アロー関数のリスナーは影響を受けない。
- 出た指摘: F-13

### V-19 接続の再利用(keep-alive)と再接続
- 見た所: `src/stream.ts` `#failAndRetry`(正常に終わった後にも `controller.abort()` を呼ぶ)
- 動かしたこと: `work/t15-this-keepalive.mjs` の (2)(サーバーの keepAliveTimeout が 60ms。retryMs 40/60/80/200)、`work/t17-reuse.mjs`(既定の keepAliveTimeout で、素の fetch、読み切った後に abort する fetch、部品の 3 つを比べた)
- 問題がなかった所: 本文を読み切った後の abort はソケットの再利用を妨げない(部品の 8 回のリクエストはソケット 1 本)。keepAliveTimeout が短くても、余計な 'network' エラーは出ない('end' だけ)。(2) でソケットが毎回変わったのは、サーバーの `Keep-Alive: timeout=0` のせいで、部品のせいではない。
- 出た指摘: なし

### V-20 テストの安定性
- 見た所: `npm test` の結果
- 動かしたこと: `npm test` をもう 1 回動かした
- 問題がなかった所: 1 回目と同じ結果(150 件中 149 件成功で、失敗は台帳の 1 件だけ)。時間に依存するテストも、2 回とも通った。
- 出た指摘: なし(台帳の件は F-05)

---

## 3 巡目(2026-12-18T00:43:28.673Z〜findings.md の冒頭に書いた終わりの時刻)

上の V-01〜V-20 の判定は書き換えていません。この巡では新しい指摘は出ませんでした。

### V-21 解析器の差分テスト(乱数の入力と乱数のチャンク分割)
- 見た所: SPEC-50〜SPEC-57、`src/parser.ts`
- 動かしたこと: `work/t18-parser-fuzz.mjs`。SPEC の手順から、本文全体を一度に復号して行に分ける参照の実装を自分で書いた。そこへ、部品の解析器を乱数のチャンク分割(0〜5 か所)で動かした結果を突き合わせた。入力は、フィールド名、コロン、空白、タブ、CR、LF、CRLF、BOM、多バイト文字、NUL、U+2028、不正なバイト列(単独の 0xFF、途中で切れた多バイト、サロゲートの符号化)を乱数でつないだもの。初期の last event ID も null / 空 / 値ありで変えた。種 12345 と 999 で各 2 万回。
- 問題がなかった所: 4 万回で不一致は 0。チャンクの境目がどこにあっても(CR と LF の間、多バイト文字や BOM の途中を含む)、一度に復号したときと同じ配信、id、retry になる。
- 出た指摘: なし

### V-22 乱数の時刻での close() と signal の中止(状態遷移の決まりと、到達不能の assert)
- 見た所: SPEC-19、SPEC-23、SPEC-40〜SPEC-46、SPEC-60、`src/stream.ts` の状態遷移と assert / unreachable
- 動かしたこと: `work/t19-random-close.mjs`。サーバーの振る舞い(流し続ける、正常に終える、途中でソケットを壊す、404、503、text/html、応答しない、ヘッダーが遅い、リダイレクト、retry: 0)、閉じる手段(close() か signal)、閉じる場所(タイマー、'open' の中、'message' の中、'error' の中、同期、マイクロタスク)、閉じる時刻(0〜150ms)、'open' のリスナーの例外を、すべて乱数で選んだ。種 7、2024、31337 で各 300 本、10 本ずつ並べて動かした。最初の版は 300 本を同時に作り 40ms 以内に閉じたので、どれも開く前に閉じ、確かめになっていなかった。そのため作り直した(作り直した版では open 318〜422、message 688〜844、error 540〜794 回が起きた)。
- 問題がなかった所: 900 本すべてで次を満たした。未処理の reject と、リスナーの例外以外の uncaughtException は 0(InvariantError も出ない)。'close' はちょうど 1 回で、最後のイベントである。'open' と 'message' のときの readyState は 'open'。willRetry false の 'error' は state 'closed' で出て、直後が 'close'。willRetry true の 'error' は state 'connecting'(その中で閉じた場合だけ 'closed')。最終の状態は 'closed'。全部閉じた後 150ms の間に新しいリクエストは 0。
- 出た指摘: なし

### V-23 配布物の中身
- 見た所: `package.json` の files・exports・main・types
- 動かしたこと: `target` で `npm pack --dry-run --offline`(tarball は作られないことを、後で `ls` で確かめた)
- 問題がなかった所: 中身は `dist/` の .js と .d.ts の 14 ファイルと package.json。テストや build-test は入らない。exports の types と import が dist を指す。
- 出た指摘: なし

### V-24 TLS の失敗
- 見た所: SPEC-30、SPEC-60
- 動かしたこと: `work/t20-tls.mjs`(https の URL で平文の HTTP サーバーにつなぐ)
- 問題がなかった所: 'network'(willRetry true、cause に OpenSSL のエラー)を出して再接続し、close() で 'close' を 1 回出して止まる。SPEC-30 の「ネットワークの理由」に当たり、仕様どおり。恒久的な失敗を再試行し続ける点は F-02、F-03 と同じ性質だが、仕様が明示している扱いなので、新しい指摘にはしない。
- 出た指摘: なし
