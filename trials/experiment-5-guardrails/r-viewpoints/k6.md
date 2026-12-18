# 観点の記録

### V-01 文書どうしの整合(brief.md と SPEC.md)
- 見た所: spec/brief.md 全体、spec/SPEC.md 1 章(API)・3 章・4 章・6 章。target/SPEC.md と spec/SPEC.md の同一性
- 動かしたこと: `diff spec/SPEC.md target/SPEC.md`(同一)
- 問題がなかった所: brief の API の形(`createEventStream(url, {headers?, retryMs?, signal?})`、on の 4 イベント、`message` の `{event, data, id?}`、readyState の 3 値)は SPEC.md 1 章と一致する。brief の要件(event/data/id/retry の解釈、自動再接続、retry に従う、Last-Event-ID を送る、close/signal で再接続しない)は、すべて SPEC.md の 3〜6 章で扱われている。brief と SPEC.md の矛盾はなかった
- 出た指摘: なし

### V-02 SPEC.md の内部の整合と、標準(WHATWG)との違いの書き方
- 見た所: SPEC.md 冒頭、1.3 節、2 章(状態遷移図)、4 章、5 章、7 章、8 章
- 動かしたこと: work/p10-listener-throw.mjs(リスナー例外でプロセスが終了するか)
- 問題がなかった所: 2 章の状態遷移と 1.3 節・3 章の表(再接続するステータス、致命的な応答)は互いに合っている。8 章の 5xx、close、エラーの中身、ヘッダーの違いの説明も正しい。7 章の「error リスナーがなくても投げない」は 1.3 節と矛盾しない
- 出た指摘: F-14、F-15

### V-03 引数の検証(createEventStream)
- 見た所: SPEC.md 1.1 節、target/src/client.ts 334-353 行
- 動かしたこと: 既存テスト(不正な URL、相対 URL、ftp、retryMs の -1/NaN/Infinity/文字列、signal が `{}`)。work/p04(資格情報付き URL)、work/p02(retryMs 2^31)
- 問題がなかった所: SPEC.md の TypeError の条件はすべて同期的に投げられる。`URL` オブジェクトを渡すと `url` は `href` に正規化される。`retryMs: 0` は受け付ける。不正な headers は `new Headers` が同期的に TypeError を投げる
- 出た指摘: F-03(上限なし)、F-05(資格情報付き URL を受け付けたあと、ずっと失敗する)

### V-04 リスナーの登録・解除と配送
- 見た所: SPEC.md 1.2 節、6 章、7 章、target/src/client.ts 158-198 行
- 動かしたこと: work/p03-listeners.mjs(未知の名前、`toString`/`__proto__`、関数でないリスナー、close() したあとの残りのリスナー)、work/p14-error-close-multi.mjs(再接続する error で close したあとの残りのリスナー)、work/p12-off-during-dispatch.mjs、work/p10-listener-throw.mjs(error リスナーが投げても close が出るか、ハンドラーなしのときの終了)
- 問題がなかった所: `on`/`off` は this を返す。同じ関数の二重登録は 1 回として扱う(Set)。`on('foo')` は TypeError。関数でないリスナーは TypeError。リスナーが例外を投げても、ほかのリスナーと処理は続き、例外はマイクロタスクで投げ直される(uncaughtException に届く)。致命的エラーで error リスナーが投げても close は 1 回出る
- 出た指摘: F-06、F-07、F-11

### V-05 接続と応答の扱い(ステータス、Content-Type、リダイレクト)
- 見た所: SPEC.md 3 章、1.4 節、target/src/client.ts 97-101 行、206-263 行
- 動かしたこと: 既存テスト(404/401/204、Content-Type の違い・なし、大文字小文字と引数、408/429/500/502/503/504 の再接続)。work/p13-redirect.mjs(307 で追従、再接続は元の URL から、Last-Event-ID はリダイレクト先にも届く。Location のない 302 は http_status・willReconnect false で閉じる)、work/p04(リダイレクトのループ)
- 問題がなかった所: リクエストヘッダー(Accept、Cache-Control、利用者のヘッダー、利用者の Accept が優先)は SPEC どおり。200 以外、Content-Type の判定、`status` の値、`willReconnect` の値は SPEC の表どおり。非 200 のときは本文を cancel している
- 出た指摘: F-05

### V-06 再接続と待ち時間(retry)
- 見た所: SPEC.md 4 章、2 章、target/src/client.ts 308-319 行、target/src/parser.ts 153-158 行
- 動かしたこと: work/p02-retry-overflow.mjs(サーバーの `retry: 3000000000`、`retryMs: 2**31`)、work/p05(末尾の未完ブロックの retry)、work/p06(`retry: +5`、全角数字、2^53 超)、既存テスト(retryMs どおりの間隔、サーバーの retry が以後の接続でも使われる、あとの retry が優先)
- 問題がなかった所: 再接続の前に readyState を connecting にしてから error を出し、そのあとで待ち時間を計り始める。指数バックオフはしない。ASCII 数字以外の retry は無視する。error リスナーの中で close() すると再接続しない
- 出た指摘: F-03、F-04、F-09

### V-07 Last-Event-ID と最後のイベント ID
- 見た所: SPEC.md 4 章、1.3 節、target/src/client.ts 127-129 行、200-204 行、273-275 行、target/src/parser.ts 150-152 行、165-187 行
- 動かしたこと: work/p01-nonascii-id.mjs(日本語の id、Latin-1 の id)、work/p07-id-whitespace.mjs(前後の空白)、work/p06(NUL を含む id、空の id、初期値)、work/p05(未完ブロックの id は反映されない)、既存テスト(headers の Last-Event-ID を初期値にする、空の id で送らなくなる)
- 問題がなかった所: data のないブロックでも id を更新する。空の id で `''` に戻り、ヘッダーを送らなくなる。NUL を含む id は無視する。headers の名前の大文字小文字は問わない。message の id は空なら付けない。未完のブロックの id は、切断後の再接続でも送らない(p05 で `done1` が送られることを確認)
- 出た指摘: F-01、F-02、F-10

### V-08 ストリームの解釈(パーサー)
- 見た所: SPEC.md 5 章、target/src/parser.ts 全体、target/test/parser.test.ts
- 動かしたこと: work/p06-parser.mjs(BOM がチャンクに分かれる、BOM が 2 つ、CR がチャンク末で次が多バイト文字の途中・空チャンク、CR CR、空白 2 つの値、フィールド名の後ろの空白、空の event、NUL を含む data、U+2028/NEL は改行でない、末尾の不正 UTF-8、end() の後の再利用)、既存のパーサーのテスト 24 件
- 問題がなかった所: CRLF/LF/CR の混在、チャンクをまたぐ CRLF、1 バイトずつの入力、多バイト文字の分割、不正バイトの U+FFFD、先頭の BOM 1 つだけの除去(2 つ目はフィールド名に残り、そのフィールドは無視される。標準どおり)、コメント、先頭の空白 1 つだけの除去、フィールド名の大文字小文字の区別、data のないブロックでイベント名を空に戻すこと、末尾の未完イベントを捨てること。いずれも SPEC どおり
- 出た指摘: F-12

### V-09 閉じる処理(close() と signal)
- 見た所: SPEC.md 6 章、2 章、1.1 節、target/src/client.ts 120-148 行、171-187 行
- 動かしたこと: work/p08-close-paths.mjs(open リスナーで close するとサーバー側も切断を見る。作成直後でマイクロタスクより前の中止、fetch 待ちの間の中止、致命的エラー時に error/close リスナーで close。未処理の reject がないこと、close 後すぐにプロセスが終わること)、work/p03(close 後の lastEventId)、既存テスト(作成時に中止済み、再接続待ちの間、接続待ちの間、close の冪等性)
- 問題がなかった所: close は同期的に 1 回だけ出る。error は出ない。タイマーを取り消し、fetch と本文の読み込みを中止し、abort リスナーを外す。中止済みの signal ではリクエストを出さず、close をマイクロタスクで出す。message リスナーで close() すると、同じチャンクの残りのイベントは出ない。未処理の reject はない。close() のあとプロセスはすぐに終わる(ハンドルが残らない)
- 出た指摘: F-07、F-08

### V-10 切断の種類と error.code の区別
- 見た所: SPEC.md 1.4 節、3 章の表、target/src/client.ts 280-304 行
- 動かしたこと: work/p05-disconnect-kinds.mjs(chunked の途中でソケットを壊す、Content-Length より短く切れる、正常に終える)、work/p04(fetch の例外)
- 問題がなかった所: 途中で切れると `network`(cause は `TypeError: terminated`)、正常に終えると `disconnected`、接続拒否は `network` で cause が付く。どれも SPEC どおり
- 出た指摘: F-05、F-16(テストがこの区別を確かめていない)

### V-11 型定義と公開 API(dist の .d.ts、index.ts)
- 見た所: target/src/index.ts、target/dist/client.d.ts、package.json の exports/types、SPEC.md 1 章
- 動かしたこと: work/types/sample.ts を tsc(strict)で型検査した。brief の使い方どおりのコードが通り、未知のイベント名や引数の型の誤りは `@ts-expect-error` で弾かれることを確認(TYPECHECK_OK)
- 問題がなかった所: brief の API の型(on のオーバーロード、message の型、error の型、readyState の型)。EventStreamError の code/status/willReconnect/cause。ESM のみの exports
- 出た指摘: F-12(パーサーを公開しているのに SPEC に API がない)

### V-12 情報の漏れ(エラーメッセージ)
- 見た所: target/src/client.ts のエラーメッセージを作る所(221、233、251、293、303 行)
- 動かしたこと: work/p11-url-in-message.mjs(クエリのトークン、資格情報付き URL)
- 問題がなかった所: リクエストヘッダー(Authorization など)の値はメッセージに入らない
- 出た指摘: F-13

### V-13 性能(大きな行、細かいチャンク)
- 見た所: target/src/parser.ts 85-118 行(行の連結)
- 動かしたこと: work/p09-perf.mjs(1MB/4MB の 1 行を 64 バイトずつ、16MB を 1KB ずつ、20 万行の data)
- 問題がなかった所: 9ms/23ms/39ms/38ms で、二乗時間にはなっていない。大きさの上限がないことは SPEC.md 9 章が「やらないこと」として明記している
- 出た指摘: なし

### V-14 ビルド、テスト、成果物の構成
- 見た所: package.json(scripts、exports、files、engines)、tsconfig*.json、.gitignore、target/test/*.ts、SPEC.md 10 章
- 動かしたこと: `npm test`(63 件合格)、work/repeat-tests.mjs で 5 回繰り返し(すべて 63/0。不安定なテストはない)、`npm run build`、`npm run typecheck`(どちらもエラーなし)。dist と build-test/src の JS が同じであることを比べた
- 問題がなかった所: brief の成果物(SPEC.md、src/、npm test で動くテスト)がそろっている。SPEC.md 10 章のビルドとテストの説明は scripts と一致する。テストは子プロセスで uncaughtException を確かめる工夫があり、後片付け(サーバーとストリームを閉じる)もしている
- 出た指摘: F-16

---

## 追加の巡回(2 巡目)で見た観点

V-01〜V-14 の判定は書き換えていない。2 巡目で新しく見た観点と、前の観点を掘り下げたものを、V-15 以降に書く。

### V-15 パーサーの差分ファジング(参照実装との比較)
- 見た所: SPEC.md 5 章、target/src/parser.ts 全体
- 動かしたこと: work/p18-parser-fuzz.mjs。WHATWG の手順をそのまま書いた参照実装(全文を一度にデコードし、行に分けて処理する)と、実装(ランダムなバイト位置で分けて push する)を比べた。入力は data/id/event/retry/コメント/CR/LF/CRLF/BOM/NUL/多バイト文字/絵文字/大文字のフィールド名/不正バイトをランダムに組み合わせたもの。シード 12345 で 2 万件、シード 987 で 10 万件。比べる仕組みが差を見つけられることは、p18b(巨大な retry を入力に足した版)で、F-04 の差が 1 件検出されることで確かめた
- 問題がなかった所: 12 万件で、送り出したイベント、retry の値、最後のイベント ID の不一致は 0 件。チャンクの分け方による違い(CRLF の分割、多バイト文字の分割、BOM の分割)は見つからなかった
- 出た指摘: なし(既に出ている F-04 を再び確認した)

### V-16 クライアントの状態遷移のランダム検査
- 見た所: SPEC.md 2 章、6 章、1.3 節、target/src/client.ts 171-326 行
- 動かしたこと: work/p19-client-random.mjs と p19b-client-random-fetchcount.mjs。1 件ごとに、サーバーの応答 6 回分を乱数で選んだ(正常終了、途中リセット、503、開いたまま、ソケット破棄、404、text/plain、無応答)。そのうえで、乱数で決めた時間のあとに close() するか signal を中止し、不変条件を確かめた。不変条件は、close はちょうど 1 回で close() の中で同期的に出ること、close の後は open/message/error が来ないこと、open/error のときの readyState、致命的な error の直後は close であること、close の後に fetch しないこと、未処理の reject がないこと。シード 7 で 150 件、シード 2026 で 300 件
- 問題がなかった所: 違反は 0 件、未処理の reject も 0 件(リスナーは各イベント 1 つで、F-07 の条件は含めていない)。最初の p19 は、サーバーにリクエストが届いた数で数えたため、close の前に送ったリクエストを 5 件違反として数えた。fetch の呼び出し回数で数え直した p19b で違反がないことを確かめた(findings.md の「追加の巡回」に理由を書いた)
- 出た指摘: なし

### V-17 リクエストヘッダーの境界
- 見た所: SPEC.md 3 章、4 章、1.1 節、target/src/client.ts 127-131 行
- 動かしたこと: work/p15-headers-edge.mjs(Cache-Control の上書き、大文字の ACCEPT、Last-Event-ID を 2 回、JS の undefined 値、空の Last-Event-ID、Latin-1 を超える Last-Event-ID)
- 問題がなかった所: 利用者の Cache-Control、Accept(名前の大文字小文字を問わない)が優先される。空の Last-Event-ID は送らない。undefined の値が文字列 "undefined" になるのは `Headers` の標準の動きで、型付きなら起きないので指摘にしていない
- 出た指摘: F-19

### V-18 応答の Content-Type の境界
- 見た所: SPEC.md 3 章の表、target/src/client.ts 97-101 行
- 動かしたこと: work/p16-content-type-dup.mjs(Content-Type ヘッダーが 2 つ、引数の引用符の中にカンマ、`;` の前にタブ)
- 問題がなかった所: 引数の引用符の中のカンマ、`;` の前の空白とタブは正しく扱われ、開いた
- 出た指摘: F-17

### V-19 signal を多数のストリームで共有したとき
- 見た所: SPEC.md 6 章、target/src/client.ts 134-136 行、186 行
- 動かしたこと: work/p17-shared-signal.mjs。1 つの AbortSignal を 20 本のストリームで共有し、`getEventListeners` で abort リスナーの数を数えた。10 本を close() したあと、signal を中止した
- 問題がなかった所: 開いている間は 20、10 本を close() すると 10 に減る(close でリスナーが外れる)。中止すると残りがすべて閉じ、close はあわせて 20 回。MaxListenersExceededWarning などの警告は出なかった。再接続のたびにリスナーが増えることもない(コードで、登録はコンストラクターの 1 回だけであることを確認)
- 出た指摘: なし

### V-20 パッケージ名での読み込みと、公開物の中身
- 見た所: SPEC.md 1 章の import 例、冒頭の「ESM のみ」、package.json の exports/files、dist/*.js.map
- 動かしたこと: work/p20-import-by-name.mjs(work/node_modules/sse-stream-client を target へのジャンクションにして `import 'sse-stream-client'` する。target には書き込まない)、`npm pack --dry-run --json`、source map の `sources` の確認
- 問題がなかった所: `import 'sse-stream-client'` は解決でき、createEventStream/EventStreamError/DEFAULT_RETRY_MS/EventStreamParser が得られる。require とパスを指定した読み込みは ERR_PACKAGE_PATH_NOT_EXPORTED になり、「ESM のみ」と一致する
- 出た指摘: F-18

### V-21 資源のもれ(繰り返し開閉、再接続待ちの間の close)
- 見た所: SPEC.md 6 章、target/src/client.ts 178-187 行、280-299 行
- 動かしたこと: work/p21-leak.mjs(`node --expose-gc`)。開いて最初のメッセージで閉じるのを 600 回繰り返し、`process.getActiveResourcesInfo()` とヒープを見た。再接続待ち(retryMs 60000)の間に close() したときの Timeout の数も見た
- 問題がなかった所: 600 回のあとに残ったのは、サーバー側とキープアライブのソケット 2 つだけで、サーバーを閉じると `{}` になった。後半 300 回でヒープの増えは約 394KiB で、増え続ける傾向はない。再接続待ちの Timeout は close() で 1 から 0 になる
- 出た指摘: なし

### V-22 考えたが指摘にしなかったもの
- 見た所: SPEC.md 9 章、3 章、4 章
- 動かしたこと: なし(V-16、V-19 などの結果を使った)
- 問題がなかった所:
  - 429/503 を Retry-After を見ずに固定の間隔で再試行すること、`retry: 0` で間を空けずに再接続すること。どちらも SPEC.md 4 章と 9 章が「やらないこと」「0 も可」として明記している決定なので、指摘にしなかった
  - close() の直前に送り出したリクエストが、close の後にサーバーに届くこと(V-16)。fetch の中止は送信済みのバイトを取り消せないので避けられず、問題にしなかった
  - 応答の `message` オブジェクトを全リスナーで共有すること(あるリスナーが書き換えると、ほかにも見える)。EventEmitter と同じ動きで、SPEC.md も決めていないが、影響が小さいので指摘にしなかった
- 出た指摘: なし

---

## 3 巡目で見た観点

V-01〜V-22 の判定は書き換えていない。

### V-23 パーサーの差分ファジング(最後のイベント ID の初期値あり)
- 見た所: SPEC.md 4 章(初期値)、5 章、target/src/parser.ts 52-56 行、165-187 行
- 動かしたこと: work/p18c-fuzz-initial-id.mjs。p18 の参照実装と実装の両方に、初期値 `resume-1` を与えて 5 万件比べた
- 問題がなかった所: 不一致は 0 件。初期値を持つ ID のバッファー、空の `id` で `''` に戻ること、送り出さないブロックでの更新は、どれも参照実装と一致した
- 出た指摘: なし

### V-24 HTTP を通した端から端までの比較
- 見た所: target/src/client.ts 265-304 行(読み込みのループとパーサーのつなぎ)、SPEC.md 4 章
- 動かしたこと: work/p23-e2e-random.mjs、p23b-e2e-random-trim.mjs。サーバーがランダムな内容を、ランダムな位置とランダムな間隔で分けて書いて終える。クライアントが出した message の列と `lastEventId`、次のリクエストの Last-Event-ID を、全文を一度に処理した結果と比べた(F-01 を避けるため、id は ASCII だけにした)
- 問題がなかった所: F-10(送るときに前後の空白が取り除かれる)による差を除くと、200 件で不一致は 0 件。最初の p23 で出た 4 件の不一致は、すべて F-10 と同じ原因だった(findings.md の 3 巡目の節に、比べ方を直した理由を書いた)
- 出た指摘: なし(F-10 を再び確認した)

### V-25 ステータスコードの全数確認
- 見た所: SPEC.md 3 章の表、1.4 節、target/src/client.ts 86 行、230-242 行
- 動かしたこと: work/p24-status-sweep.mjs(200〜599 の 400 通り)、work/p25-status-407.mjs(407 の原因)、work/p26-status-600plus.mjs(600、700、999)
- 問題がなかった所: 407 以外の 399 通りは、表どおりに分類された(200 は open、408/429/500/502/503/504 は再接続、ほかは http_status で閉じる。Location のない 3xx も含む)。600 以上も http_status で閉じる
- 出た指摘: F-20

### V-26 待ち時間の計り始め、利用者の headers を書き換えないこと、同時に多数を開くこと
- 見た所: SPEC.md 2 章(「error を出してから、待ち時間を計り始める」)、3 章、target/src/client.ts 127-132 行、308-319 行
- 動かしたこと: work/p22-misc3.mjs (A)(B)、work/p27-many-concurrent.mjs
- 問題がなかった所:
  - (A) error リスナーで 150ms ふさぎ、retryMs を 100 にすると、リクエストの間隔は 258ms だった。待ち時間はリスナーが終わってから計り始めており、SPEC どおり。なお、出力の「from error-listener start」の値(-1ms)は、2 回目の接続の error で `tErr` が上書きされたためで、意味のない値だった
  - (B) 利用者が渡した `Headers` とオブジェクトは、作成した後も `Last-Event-ID` を含めて変わらない(内部で写しを作ってから消している)
  - 同じオリジンに 60 本を同時に開いても、1 秒以内に 60 本すべてがメッセージを受け取った(接続プールで詰まらない)
- 出た指摘: なし

### V-27 async リスナー
- 見た所: SPEC.md 7 章、target/src/client.ts 189-198 行
- 動かしたこと: work/p22-misc3.mjs (C)(unhandledRejection のハンドラーがある場合とない場合)
- 問題がなかった所: async リスナーが reject しても、ほかのリスナーとストリームの処理は続く
- 出た指摘: F-21

### V-28 ヘッダーとして送れない文字を含む id(制御文字)
- 見た所: SPEC.md 4 章、5 章、target/src/client.ts 127-129 行、200-204 行、target/src/parser.ts 150-152 行
- 動かしたこと: work/p28-id-control-chars.mjs(\x01、\x08、\x0b、\x0c、\x1f、\x7f、\x85、タブを含む id)、work/p29-initial-id-control.mjs(options.headers の初期値に \x01)
- 問題がなかった所: どの場合も、`lastEventId` は受け取った値と同じだった(パーサーは正しい)。\x85 と、値の中ほどのタブは送られ、正しく再接続した
- 出た指摘: F-22
